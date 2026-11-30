using System.Data;
using System.Data.Common;
using System.Globalization;
using System.Text;
using System.Text.Json;
using EgicAssignment.Core.Reporting;
using Microsoft.Data.SqlClient;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Configuration;

namespace EgicAssignment.Infrastructure.Reporting;

public class ConfiguredDataSourceOption
{
    public string Name { get; set; } = string.Empty;
    public string Type { get; set; } = "sqlserver";
    public string Description { get; set; } = string.Empty;
    public string Connection { get; set; } = string.Empty;
    public List<string>? AllowedTables { get; set; }
    public int MaxRows { get; set; } = 1000;
    public int CommandTimeoutSeconds { get; set; } = 15;
}

public class DataSourceRegistry(IConfiguration configuration)
{
    private static readonly HashSet<string> InternalExcludedTables = new(StringComparer.OrdinalIgnoreCase)
    {
        "__EFMigrationsHistory",
        "SavedReports",
        "ReportSchedules",
        "ReportScheduleRuns",
        "sysdiagrams"
    };

    public IReadOnlyList<ConfiguredDataSourceOption> GetConfiguredSources()
    {
        var list = new List<ConfiguredDataSourceOption>();
        foreach (var section in configuration.GetSection("ReportDataSources").GetChildren())
        {
            var name = section["Name"];
            if (string.IsNullOrWhiteSpace(name))
            {
                continue;
            }

            var allowed = section.GetSection("AllowedTables")
                .GetChildren()
                .Select(c => c.Value)
                .Where(v => !string.IsNullOrWhiteSpace(v))
                .Select(v => v!)
                .ToList();

            list.Add(new ConfiguredDataSourceOption
            {
                Name = name,
                Type = section["Type"] ?? "sqlserver",
                Description = section["Description"] ?? string.Empty,
                Connection = section["Connection"] ?? string.Empty,
                AllowedTables = allowed.Count > 0 ? allowed : null,
                MaxRows = int.TryParse(section["MaxRows"], out var mr) ? mr : 1000,
                CommandTimeoutSeconds = int.TryParse(section["CommandTimeoutSeconds"], out var ct) ? ct : 15
            });
        }

        // Also allow hot-swappable datasources.json in repo root or API directory without rebuilding
        foreach (var candidatePath in GetCandidateExternalConfigPaths())
        {
            if (!File.Exists(candidatePath))
            {
                continue;
            }

            try
            {
                var raw = File.ReadAllText(candidatePath);
                var extra = JsonSerializer.Deserialize<List<ConfiguredDataSourceOption>>(raw, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true,
                    ReadCommentHandling = JsonCommentHandling.Skip,
                    AllowTrailingCommas = true
                });

                if (extra is not null)
                {
                    foreach (var item in extra.Where(x => !string.IsNullOrWhiteSpace(x.Name)))
                    {
                        var existingIdx = list.FindIndex(x => x.Name.Equals(item.Name, StringComparison.OrdinalIgnoreCase));
                        if (existingIdx >= 0) list[existingIdx] = item;
                        else list.Add(item);
                    }
                }
            }
            catch
            {
                // Ignore malformed optional override file
            }
        }

        if (!list.Any(s => s.Name.Equals("cars_db", StringComparison.OrdinalIgnoreCase)))
        {
            list.Insert(0, new ConfiguredDataSourceOption
            {
                Name = "cars_db",
                Type = "sqlserver",
                Description = "Cars & Products SQL Server database (Task 1)",
                Connection = "DefaultConnection",
                AllowedTables = ["Cars", "Products", "CatalogItems", "TraderLocations"]
            });
        }

        return list;
    }

    public ConfiguredDataSourceOption? FindSource(string name) =>
        GetConfiguredSources().FirstOrDefault(s => s.Name.Equals(name, StringComparison.OrdinalIgnoreCase));

    public async Task<DataSourceSchemaDto> IntrospectSchemaAsync(
        ConfiguredDataSourceOption source,
        CancellationToken cancellationToken = default)
    {
        var type = source.Type.Trim().ToLowerInvariant();
        return type switch
        {
            "sqlserver" => await IntrospectSqlServerAsync(source, cancellationToken),
            "sqlite" => await IntrospectSqliteFileAsync(source, cancellationToken),
            "csv" => await IntrospectCsvSourceAsync(source, cancellationToken),
            _ => throw new InvalidOperationException($"Unsupported data source type '{source.Type}'. Supported types: sqlserver, sqlite, csv.")
        };
    }

    public async Task<(List<string> ColumnNames, List<Dictionary<string, object?>> Rows, bool RowLimitReached)> ExecuteQueryAsync(
        ConfiguredDataSourceOption source,
        PreparedSqlQuery prepared,
        int? maxRowsOverride = null,
        CancellationToken cancellationToken = default)
    {
        var maxRows = maxRowsOverride ?? (source.MaxRows > 0 ? source.MaxRows : 1000);
        var timeout = source.CommandTimeoutSeconds > 0 ? source.CommandTimeoutSeconds : 15;
        var type = source.Type.Trim().ToLowerInvariant();

        if (type == "sqlserver")
        {
            var connStr = ResolveConnectionString(source.Connection);
            await using var conn = new SqlConnection(connStr);
            await conn.OpenAsync(cancellationToken);
            return await RunDbCommandAsync(conn, prepared, maxRows, timeout, cancellationToken);
        }

        if (type == "sqlite")
        {
            var connStr = ResolveSqliteConnectionString(source.Connection);
            await using var conn = new SqliteConnection(connStr);
            await conn.OpenAsync(cancellationToken);
            return await RunDbCommandAsync(conn, prepared, maxRows, timeout, cancellationToken);
        }

        if (type == "csv")
        {
            await using var conn = await BuildInMemoryCsvDatabaseAsync(source, cancellationToken);
            return await RunDbCommandAsync(conn, prepared, maxRows, timeout, cancellationToken);
        }

        throw new InvalidOperationException($"Unsupported data source type '{source.Type}'.");
    }

    private static async Task<(List<string> ColumnNames, List<Dictionary<string, object?>> Rows, bool RowLimitReached)> RunDbCommandAsync(
        DbConnection conn,
        PreparedSqlQuery prepared,
        int maxRows,
        int timeoutSeconds,
        CancellationToken cancellationToken)
    {
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = prepared.ExecutableSql;
        cmd.CommandTimeout = timeoutSeconds;

        foreach (var p in prepared.Parameters)
        {
            var dbParam = cmd.CreateParameter();
            dbParam.ParameterName = p.Name;
            dbParam.Value = p.Value ?? DBNull.Value;
            cmd.Parameters.Add(dbParam);
        }

        await using var reader = await cmd.ExecuteReaderAsync(cancellationToken);
        var colNames = new List<string>(reader.FieldCount);
        for (var i = 0; i < reader.FieldCount; i++)
        {
            colNames.Add(reader.GetName(i));
        }

        var rows = new List<Dictionary<string, object?>>();
        var limitReached = false;

        while (await reader.ReadAsync(cancellationToken))
        {
            if (rows.Count >= maxRows)
            {
                limitReached = true;
                break;
            }

            var row = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
            for (var i = 0; i < reader.FieldCount; i++)
            {
                var val = reader.IsDBNull(i) ? null : reader.GetValue(i);
                row[colNames[i]] = val;
            }
            rows.Add(row);
        }

        return (colNames, rows, limitReached);
    }

    private async Task<DataSourceSchemaDto> IntrospectSqlServerAsync(
        ConfiguredDataSourceOption source,
        CancellationToken cancellationToken)
    {
        var connStr = ResolveConnectionString(source.Connection);
        await using var conn = new SqlConnection(connStr);
        await conn.OpenAsync(cancellationToken);

        const string sql = """
            SELECT t.TABLE_NAME, c.COLUMN_NAME, c.DATA_TYPE
            FROM INFORMATION_SCHEMA.TABLES t
            JOIN INFORMATION_SCHEMA.COLUMNS c
              ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
            WHERE t.TABLE_TYPE = 'BASE TABLE'
              AND t.TABLE_SCHEMA = 'dbo'
            ORDER BY t.TABLE_NAME, c.ORDINAL_POSITION;
            """;

        await using var cmd = new SqlCommand(sql, conn) { CommandTimeout = 15 };
        await using var reader = await cmd.ExecuteReaderAsync(cancellationToken);

        var allowedSet = source.AllowedTables is { Count: > 0 }
            ? source.AllowedTables.ToHashSet(StringComparer.OrdinalIgnoreCase)
            : null;

        var byTable = new Dictionary<string, List<DataSourceColumnSchema>>(StringComparer.OrdinalIgnoreCase);

        while (await reader.ReadAsync(cancellationToken))
        {
            var tableName = reader.GetString(0);
            if (IsInternalTable(tableName))
            {
                continue;
            }

            if (allowedSet is not null && !allowedSet.Contains(tableName))
            {
                continue;
            }

            var colName = reader.GetString(1);
            var dataType = reader.GetString(2);

            if (!byTable.TryGetValue(tableName, out var cols))
            {
                cols = [];
                byTable[tableName] = cols;
            }
            cols.Add(new DataSourceColumnSchema(colName, dataType));
        }

        var tables = byTable
            .Select(kvp => new DataSourceTableSchema(kvp.Key, kvp.Value))
            .ToList();

        return new DataSourceSchemaDto(source.Name, "sqlserver", source.Description, tables);
    }

    private async Task<DataSourceSchemaDto> IntrospectSqliteFileAsync(
        ConfiguredDataSourceOption source,
        CancellationToken cancellationToken)
    {
        var connStr = ResolveSqliteConnectionString(source.Connection);
        await using var conn = new SqliteConnection(connStr);
        await conn.OpenAsync(cancellationToken);
        var tables = await ReadSqliteSchemaTablesAsync(conn, source.AllowedTables, cancellationToken);
        return new DataSourceSchemaDto(source.Name, "sqlite", source.Description, tables);
    }

    private async Task<DataSourceSchemaDto> IntrospectCsvSourceAsync(
        ConfiguredDataSourceOption source,
        CancellationToken cancellationToken)
    {
        await using var conn = await BuildInMemoryCsvDatabaseAsync(source, cancellationToken);
        var tables = await ReadSqliteSchemaTablesAsync(conn, source.AllowedTables, cancellationToken);
        return new DataSourceSchemaDto(source.Name, "csv", source.Description, tables);
    }

    private static async Task<List<DataSourceTableSchema>> ReadSqliteSchemaTablesAsync(
        SqliteConnection conn,
        List<string>? allowedTables,
        CancellationToken cancellationToken)
    {
        var allowedSet = allowedTables is { Count: > 0 }
            ? allowedTables.ToHashSet(StringComparer.OrdinalIgnoreCase)
            : null;

        var tableNames = new List<string>();
        await using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name;";
            await using var reader = await cmd.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                var tName = reader.GetString(0);
                if (!IsInternalTable(tName) && (allowedSet is null || allowedSet.Contains(tName)))
                {
                    tableNames.Add(tName);
                }
            }
        }

        var result = new List<DataSourceTableSchema>();
        foreach (var tableName in tableNames)
        {
            var cols = new List<DataSourceColumnSchema>();
            await using var colCmd = conn.CreateCommand();
            colCmd.CommandText = $"PRAGMA table_info(\"{tableName.Replace("\"", "\"\"")}\");";
            await using var colReader = await colCmd.ExecuteReaderAsync(cancellationToken);
            while (await colReader.ReadAsync(cancellationToken))
            {
                var cName = colReader.GetString(1);
                var cType = colReader.IsDBNull(2) || string.IsNullOrWhiteSpace(colReader.GetString(2))
                    ? "TEXT"
                    : colReader.GetString(2);
                cols.Add(new DataSourceColumnSchema(cName, cType));
            }
            result.Add(new DataSourceTableSchema(tableName, cols));
        }

        return result;
    }

    private async Task<SqliteConnection> BuildInMemoryCsvDatabaseAsync(
        ConfiguredDataSourceOption source,
        CancellationToken cancellationToken)
    {
        var resolvedPath = ResolveFileOrDirectoryPath(ExpandEnvPlaceholders(source.Connection));
        List<string> csvFiles;

        if (File.Exists(resolvedPath) && resolvedPath.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
        {
            csvFiles = [resolvedPath];
        }
        else if (Directory.Exists(resolvedPath))
        {
            csvFiles = Directory.GetFiles(resolvedPath, "*.csv", SearchOption.TopDirectoryOnly)
                .OrderBy(f => f, StringComparer.OrdinalIgnoreCase)
                .ToList();
        }
        else
        {
            throw new FileNotFoundException($"CSV data source path '{resolvedPath}' was not found.");
        }

        var conn = new SqliteConnection("Data Source=:memory:");
        await conn.OpenAsync(cancellationToken);

        foreach (var file in csvFiles)
        {
            var tableName = SanitizeIdentifier(Path.GetFileNameWithoutExtension(file));
            var allRows = ParseCsvFile(file);
            if (allRows.Count == 0)
            {
                continue;
            }

            var headers = allRows[0].Select(SanitizeIdentifier).ToList();
            var dataRows = allRows.Skip(1).Where(r => r.Any(cell => !string.IsNullOrWhiteSpace(cell))).ToList();
            var colTypes = InferCsvColumnTypes(headers.Count, dataRows);

            var colDefs = headers.Select((h, idx) => $"\"{h}\" {colTypes[idx]}");
            await using (var createCmd = conn.CreateCommand())
            {
                createCmd.CommandText = $"CREATE TABLE \"{tableName}\" ({string.Join(", ", colDefs)});";
                await createCmd.ExecuteNonQueryAsync(cancellationToken);
            }

            await using var tx = await conn.BeginTransactionAsync(cancellationToken);
            await using var insertCmd = conn.CreateCommand();
            insertCmd.Transaction = (SqliteTransaction)tx;

            var paramPlaceholders = headers.Select((_, idx) => $"@c{idx}").ToList();
            insertCmd.CommandText =
                $"INSERT INTO \"{tableName}\" ({string.Join(", ", headers.Select(h => $"\"{h}\""))}) VALUES ({string.Join(", ", paramPlaceholders)});";

            var sqliteParams = headers.Select((_, idx) =>
            {
                var p = insertCmd.CreateParameter();
                p.ParameterName = $"@c{idx}";
                insertCmd.Parameters.Add(p);
                return p;
            }).ToList();

            foreach (var row in dataRows)
            {
                for (var idx = 0; idx < headers.Count; idx++)
                {
                    var cell = idx < row.Count ? row[idx].Trim() : string.Empty;
                    if (string.IsNullOrEmpty(cell))
                    {
                        sqliteParams[idx].Value = DBNull.Value;
                    }
                    else if (colTypes[idx] == "INTEGER" && long.TryParse(cell, NumberStyles.Integer, CultureInfo.InvariantCulture, out var lVal))
                    {
                        sqliteParams[idx].Value = lVal;
                    }
                    else if (colTypes[idx] == "REAL" && double.TryParse(cell, NumberStyles.Float, CultureInfo.InvariantCulture, out var dVal))
                    {
                        sqliteParams[idx].Value = dVal;
                    }
                    else
                    {
                        sqliteParams[idx].Value = cell;
                    }
                }
                await insertCmd.ExecuteNonQueryAsync(cancellationToken);
            }

            await tx.CommitAsync(cancellationToken);
        }

        return conn;
    }

    private static List<string> InferCsvColumnTypes(int colCount, List<List<string>> rows)
    {
        var types = new List<string>(colCount);
        for (var col = 0; col < colCount; col++)
        {
            var nonEmpty = rows
                .Select(r => col < r.Count ? r[col].Trim() : string.Empty)
                .Where(v => !string.IsNullOrEmpty(v))
                .ToList();

            if (nonEmpty.Count == 0)
            {
                types.Add("TEXT");
                continue;
            }

            if (nonEmpty.All(v => long.TryParse(v, NumberStyles.Integer, CultureInfo.InvariantCulture, out _)))
            {
                types.Add("INTEGER");
            }
            else if (nonEmpty.All(v => double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out _)))
            {
                types.Add("REAL");
            }
            else
            {
                types.Add("TEXT");
            }
        }
        return types;
    }

    private static List<List<string>> ParseCsvFile(string filePath)
    {
        var text = File.ReadAllText(filePath, Encoding.UTF8);
        var rows = new List<List<string>>();
        var currentRow = new List<string>();
        var cell = new StringBuilder();
        var inQuotes = false;

        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (inQuotes)
            {
                if (c == '"')
                {
                    if (i + 1 < text.Length && text[i + 1] == '"')
                    {
                        cell.Append('"');
                        i++;
                    }
                    else
                    {
                        inQuotes = false;
                    }
                }
                else
                {
                    cell.Append(c);
                }
            }
            else
            {
                if (c == '"')
                {
                    inQuotes = true;
                }
                else if (c == ',')
                {
                    currentRow.Add(cell.ToString());
                    cell.Clear();
                }
                else if (c == '\r')
                {
                    continue;
                }
                else if (c == '\n')
                {
                    currentRow.Add(cell.ToString());
                    cell.Clear();
                    if (currentRow.Count > 0)
                    {
                        rows.Add(currentRow);
                    }
                    currentRow = [];
                }
                else
                {
                    cell.Append(c);
                }
            }
        }

        if (cell.Length > 0 || currentRow.Count > 0)
        {
            currentRow.Add(cell.ToString());
            rows.Add(currentRow);
        }

        return rows;
    }

    private static string SanitizeIdentifier(string raw)
    {
        var sb = new StringBuilder(raw.Length);
        foreach (var ch in raw.Trim())
        {
            sb.Append(char.IsLetterOrDigit(ch) || ch == '_' ? ch : '_');
        }
        var clean = sb.ToString().Trim('_');
        if (string.IsNullOrEmpty(clean) || char.IsDigit(clean[0]))
        {
            clean = "col_" + clean;
        }
        return clean;
    }

    private string ResolveConnectionString(string rawConnection)
    {
        var expanded = ExpandEnvPlaceholders(rawConnection);
        var named = configuration.GetConnectionString(expanded);
        if (!string.IsNullOrWhiteSpace(named))
        {
            return ExpandEnvPlaceholders(named);
        }
        return expanded;
    }

    private string ResolveSqliteConnectionString(string rawConnection)
    {
        var expanded = ExpandEnvPlaceholders(rawConnection);
        if (expanded.Contains("Data Source=", StringComparison.OrdinalIgnoreCase))
        {
            var builder = new SqliteConnectionStringBuilder(expanded)
            {
                Mode = SqliteOpenMode.ReadOnly
            };
            builder.DataSource = ResolveFileOrDirectoryPath(builder.DataSource);
            return builder.ToString();
        }

        var filePath = ResolveFileOrDirectoryPath(expanded);
        return new SqliteConnectionStringBuilder
        {
            DataSource = filePath,
            Mode = SqliteOpenMode.ReadOnly
        }.ToString();
    }

    private string ExpandEnvPlaceholders(string input)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return string.Empty;
        }

        var start = input.IndexOf("${", StringComparison.Ordinal);
        if (start < 0)
        {
            return input;
        }

        var sb = new StringBuilder();
        var pos = 0;
        while (pos < input.Length)
        {
            var open = input.IndexOf("${", pos, StringComparison.Ordinal);
            if (open < 0)
            {
                sb.Append(input[pos..]);
                break;
            }
            sb.Append(input[pos..open]);
            var close = input.IndexOf('}', open + 2);
            if (close < 0)
            {
                sb.Append(input[open..]);
                break;
            }
            var key = input[(open + 2)..close];
            var val = Environment.GetEnvironmentVariable(key) ?? configuration[key] ?? string.Empty;
            sb.Append(val);
            pos = close + 1;
        }
        return sb.ToString();
    }

    private static string ResolveFileOrDirectoryPath(string rawPath)
    {
        if (Path.IsPathRooted(rawPath))
        {
            return rawPath;
        }

        foreach (var root in GetCandidateRootDirectories())
        {
            var combined = Path.GetFullPath(Path.Combine(root, rawPath));
            if (File.Exists(combined) || Directory.Exists(combined))
            {
                return combined;
            }
        }

        return Path.GetFullPath(rawPath);
    }

    private static IEnumerable<string> GetCandidateExternalConfigPaths() =>
        GetCandidateRootDirectories().Select(dir => Path.Combine(dir, "datasources.json")).Distinct();

    private static IEnumerable<string> GetCandidateRootDirectories()
    {
        var dirs = new List<string>();
        var current = Directory.GetCurrentDirectory();
        for (var i = 0; i < 5 && !string.IsNullOrEmpty(current); i++)
        {
            dirs.Add(current);
            current = Directory.GetParent(current)?.FullName ?? string.Empty;
        }
        return dirs;
    }

    private static bool IsInternalTable(string tableName) =>
        InternalExcludedTables.Contains(tableName) ||
        tableName.StartsWith("Hangfire", StringComparison.OrdinalIgnoreCase);
}
