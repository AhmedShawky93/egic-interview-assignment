using System.Text;
using System.Text.RegularExpressions;

namespace EgicAssignment.Core.Reporting;

public record BoundSqlParameter(string Name, object? Value);

public record PreparedSqlQuery(
    string ExecutableSql,
    IReadOnlyList<BoundSqlParameter> Parameters,
    IReadOnlyList<string> ReferencedTables);

public static partial class SqlSafetyGuard
{
    private static readonly HashSet<string> ForbiddenKeywords = new(StringComparer.OrdinalIgnoreCase)
    {
        "INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "CREATE", "TRUNCATE",
        "EXEC", "EXECUTE", "MERGE", "GRANT", "REVOKE", "DENY", "BACKUP", "RESTORE",
        "OPENROWSET", "OPENDATASOURCE", "BULK", "PRAGMA", "ATTACH", "DETACH", "VACUUM"
    };

    public static (bool IsSafe, string? ErrorMessage, IReadOnlyList<string> ReferencedTables) ValidateReadOnlySelect(
        string? sql,
        IReadOnlyCollection<string>? whitelistedTables = null,
        IReadOnlyDictionary<string, HashSet<string>>? whitelistedColumnsByTable = null)
    {
        if (string.IsNullOrWhiteSpace(sql))
        {
            return (false, "SQL query cannot be empty.", []);
        }

        var trimmed = sql.Trim();

        var stripped = StripLiteralsAndCheckComments(trimmed, out var hasComments, out var unclosedLiteral);
        if (unclosedLiteral)
        {
            return (false, "SQL query contains an unclosed string or identifier quote.", []);
        }

        if (hasComments)
        {
            return (false, "SQL comments (-- or /* */) are not allowed.", []);
        }

        var withoutTrailingSemicolon = stripped.TrimEnd();
        if (withoutTrailingSemicolon.EndsWith(';'))
        {
            withoutTrailingSemicolon = withoutTrailingSemicolon[..^1].TrimEnd();
        }

        if (withoutTrailingSemicolon.Contains(';'))
        {
            return (false, "Multiple SQL statements are not allowed. Only a single SELECT statement is permitted.", []);
        }

        var words = WordTokenRegex().Matches(withoutTrailingSemicolon)
            .Select(m => m.Value)
            .ToList();

        if (words.Count == 0)
        {
            return (false, "SQL query does not contain a valid SELECT statement.", []);
        }

        var firstWord = words[0];
        if (!firstWord.Equals("SELECT", StringComparison.OrdinalIgnoreCase) &&
            !firstWord.Equals("WITH", StringComparison.OrdinalIgnoreCase))
        {
            return (false, $"Only a read-only SELECT query is allowed (found '{firstWord}').", []);
        }

        if (!words.Any(w => w.Equals("SELECT", StringComparison.OrdinalIgnoreCase)))
        {
            return (false, "Query must contain a SELECT clause.", []);
        }

        foreach (var word in words)
        {
            if (ForbiddenKeywords.Contains(word))
            {
                return (false, $"Forbidden SQL keyword '{word.ToUpperInvariant()}' is not allowed in read-only reports.", []);
            }

            if (word.StartsWith("xp_", StringComparison.OrdinalIgnoreCase) ||
                word.StartsWith("sp_", StringComparison.OrdinalIgnoreCase))
            {
                return (false, $"System stored procedures ('{word}') are not allowed.", []);
            }
        }

        if (SelectIntoRegex().IsMatch(withoutTrailingSemicolon))
        {
            return (false, "SELECT ... INTO is not allowed in read-only reports.", []);
        }

        var cteNames = CteNameRegex().Matches(trimmed)
            .Select(m => CleanIdentifier(m.Groups[1].Value))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var referencedTables = new List<string>();
        var aliasMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        foreach (Match match in FromJoinTableRegex().Matches(trimmed))
        {
            var rawTable = CleanIdentifier(match.Groups[1].Value);
            if (string.IsNullOrWhiteSpace(rawTable) || rawTable.StartsWith('('))
            {
                continue;
            }

            if (cteNames.Contains(rawTable))
            {
                continue;
            }

            var tableName = rawTable.Contains('.')
                ? rawTable.Split('.').Last()
                : rawTable;

            if (!referencedTables.Contains(tableName, StringComparer.OrdinalIgnoreCase))
            {
                referencedTables.Add(tableName);
            }

            aliasMap[tableName] = tableName;
            var rawAlias = match.Groups[2].Value;
            if (!string.IsNullOrWhiteSpace(rawAlias) && !SqlClauseStopWords.Contains(rawAlias))
            {
                aliasMap[CleanIdentifier(rawAlias)] = tableName;
            }
        }

        if (whitelistedTables is { Count: > 0 })
        {
            var allowedSet = whitelistedTables.ToHashSet(StringComparer.OrdinalIgnoreCase);
            foreach (var table in referencedTables)
            {
                if (!allowedSet.Contains(table))
                {
                    return (false,
                        $"Table '{table}' is not in the whitelisted tables for this data source. Allowed tables: {string.Join(", ", whitelistedTables)}.",
                        referencedTables);
                }
            }
        }

        if (whitelistedColumnsByTable is { Count: > 0 } && aliasMap.Count > 0)
        {
            foreach (Match qCol in QualifiedColumnRegex().Matches(StripStringLiteralsOnly(trimmed)))
            {
                var qualifier = CleanIdentifier(qCol.Groups[1].Value);
                var colName = CleanIdentifier(qCol.Groups[2].Value);
                if (colName == "*" || !aliasMap.TryGetValue(qualifier, out var resolvedTable))
                {
                    continue;
                }

                if (whitelistedColumnsByTable.TryGetValue(resolvedTable, out var allowedCols) &&
                    !allowedCols.Contains(colName))
                {
                    return (false,
                        $"Column '{qualifier}.{colName}' does not exist on table '{resolvedTable}'. Valid columns: {string.Join(", ", allowedCols)}.",
                        referencedTables);
                }
            }
        }

        return (true, null, referencedTables);
    }

    public static IReadOnlySet<string> ExtractNamedParameters(string sql)
    {
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var clean = StripStringLiteralsOnly(sql);
        foreach (Match match in ColonParamRegex().Matches(clean))
        {
            names.Add(match.Groups[1].Value);
        }
        return names;
    }

    public static PreparedSqlQuery BindParameters(
        string sql,
        IReadOnlyDictionary<string, object?> parameterValues)
    {
        var trimmed = sql.Trim();
        if (trimmed.EndsWith(';'))
        {
            trimmed = trimmed[..^1].TrimEnd();
        }

        var (_, _, tables) = ValidateReadOnlySelect(trimmed);
        var boundParams = new List<BoundSqlParameter>();

        // 1. Expand `expr IN (:param)` outside string literals
        var afterIn = InClauseParamRegex().Replace(trimmed, match =>
        {
            var lhsExpr = match.Groups[1].Value;
            var paramName = match.Groups[2].Value;

            if (!TryLookup(parameterValues, paramName, out var rawVal) || rawVal is null)
            {
                return "(1 = 1)";
            }

            if (rawVal is string s && s.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                return "(1 = 1)";
            }

            if (rawVal is IEnumerable<object?> listObj)
            {
                var items = listObj.Where(x => x is not null).ToList();
                if (items.Count == 0 ||
                    (items.Count == 1 && items[0]?.ToString()?.Equals("all", StringComparison.OrdinalIgnoreCase) == true))
                {
                    return "(1 = 1)";
                }

                var placeholders = new List<string>(items.Count);
                for (var i = 0; i < items.Count; i++)
                {
                    var pName = $"@__rp_{paramName}_{i}";
                    placeholders.Add(pName);
                    boundParams.Add(new BoundSqlParameter(pName, items[i]));
                }

                return $"{lhsExpr} IN ({string.Join(", ", placeholders)})";
            }

            var singleName = $"@__rp_{paramName}_0";
            boundParams.Add(new BoundSqlParameter(singleName, rawVal));
            return $"{lhsExpr} IN ({singleName})";
        });

        // 2. Replace scalar `:param` outside string literals
        var sb = new StringBuilder(afterIn.Length + 32);
        var addedScalar = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var idx = 0;
        while (idx < afterIn.Length)
        {
            var ch = afterIn[idx];
            if (ch == '\'')
            {
                sb.Append(ch);
                idx++;
                while (idx < afterIn.Length)
                {
                    sb.Append(afterIn[idx]);
                    if (afterIn[idx] == '\'')
                    {
                        if (idx + 1 < afterIn.Length && afterIn[idx + 1] == '\'')
                        {
                            sb.Append(afterIn[idx + 1]);
                            idx += 2;
                            continue;
                        }
                        idx++;
                        break;
                    }
                    idx++;
                }
                continue;
            }

            if (ch == ':' &&
                (idx == 0 || afterIn[idx - 1] != ':') &&
                idx + 1 < afterIn.Length &&
                (char.IsLetter(afterIn[idx + 1]) || afterIn[idx + 1] == '_'))
            {
                var start = idx + 1;
                var end = start;
                while (end < afterIn.Length && (char.IsLetterOrDigit(afterIn[end]) || afterIn[end] == '_'))
                {
                    end++;
                }

                var paramName = afterIn[start..end];
                var sqlParamName = $"@__rp_{paramName}";
                sb.Append(sqlParamName);

                if (addedScalar.Add(sqlParamName))
                {
                    TryLookup(parameterValues, paramName, out var val);
                    boundParams.Add(new BoundSqlParameter(sqlParamName, val));
                }

                idx = end;
                continue;
            }

            sb.Append(ch);
            idx++;
        }

        return new PreparedSqlQuery(sb.ToString(), boundParams, tables);
    }

    private static bool TryLookup(IReadOnlyDictionary<string, object?> dict, string key, out object? value)
    {
        foreach (var kvp in dict)
        {
            if (kvp.Key.Equals(key, StringComparison.OrdinalIgnoreCase))
            {
                value = kvp.Value;
                return true;
            }
        }
        value = null;
        return false;
    }

    private static string CleanIdentifier(string raw) =>
        raw.Trim().Trim('[', ']', '"', '`');

    private static string StripStringLiteralsOnly(string sql)
    {
        var sb = new StringBuilder(sql.Length);
        var i = 0;
        while (i < sql.Length)
        {
            if (sql[i] == '\'')
            {
                sb.Append("''");
                i++;
                while (i < sql.Length)
                {
                    if (sql[i] == '\'')
                    {
                        if (i + 1 < sql.Length && sql[i + 1] == '\'')
                        {
                            i += 2;
                            continue;
                        }
                        i++;
                        break;
                    }
                    i++;
                }
            }
            else
            {
                sb.Append(sql[i]);
                i++;
            }
        }
        return sb.ToString();
    }

    private static string StripLiteralsAndCheckComments(
        string sql,
        out bool hasComments,
        out bool unclosedLiteral)
    {
        hasComments = false;
        unclosedLiteral = false;
        var sb = new StringBuilder(sql.Length);
        var i = 0;

        while (i < sql.Length)
        {
            var c = sql[i];

            if (c == '-' && i + 1 < sql.Length && sql[i + 1] == '-')
            {
                hasComments = true;
                return sb.ToString();
            }

            if (c == '/' && i + 1 < sql.Length && sql[i + 1] == '*')
            {
                hasComments = true;
                return sb.ToString();
            }

            if (c == '\'')
            {
                sb.Append(' ');
                i++;
                var closed = false;
                while (i < sql.Length)
                {
                    if (sql[i] == '\'')
                    {
                        if (i + 1 < sql.Length && sql[i + 1] == '\'')
                        {
                            i += 2;
                            continue;
                        }
                        i++;
                        closed = true;
                        break;
                    }
                    i++;
                }

                if (!closed)
                {
                    unclosedLiteral = true;
                    return sb.ToString();
                }
                continue;
            }

            if (c == '"')
            {
                sb.Append(' ');
                i++;
                var closed = false;
                while (i < sql.Length)
                {
                    if (sql[i] == '"')
                    {
                        i++;
                        closed = true;
                        break;
                    }
                    i++;
                }
                if (!closed)
                {
                    unclosedLiteral = true;
                    return sb.ToString();
                }
                continue;
            }

            if (c == '[')
            {
                sb.Append(' ');
                i++;
                var closed = false;
                while (i < sql.Length)
                {
                    if (sql[i] == ']')
                    {
                        i++;
                        closed = true;
                        break;
                    }
                    i++;
                }
                if (!closed)
                {
                    unclosedLiteral = true;
                    return sb.ToString();
                }
                continue;
            }

            sb.Append(c);
            i++;
        }

        return sb.ToString();
    }

    private static readonly HashSet<string> SqlClauseStopWords = new(StringComparer.OrdinalIgnoreCase)
    {
        "WHERE", "JOIN", "INNER", "LEFT", "RIGHT", "FULL", "CROSS", "ON",
        "GROUP", "ORDER", "HAVING", "LIMIT", "OFFSET", "UNION", "AS"
    };

    [GeneratedRegex(@"\b[A-Za-z_][A-Za-z0-9_]*\b")]
    private static partial Regex WordTokenRegex();

    [GeneratedRegex(@"\bSELECT\b[\s\S]*?\bINTO\b", RegexOptions.IgnoreCase)]
    private static partial Regex SelectIntoRegex();

    [GeneratedRegex(@"\b(?:WITH|,)\s*([A-Za-z_][A-Za-z0-9_]*)\s+AS\s*\(", RegexOptions.IgnoreCase)]
    private static partial Regex CteNameRegex();

    [GeneratedRegex(@"\b(?:FROM|JOIN)\s+([\[""`]?[A-Za-z_][A-Za-z0-9_\.]*[\]""`]?)(?:\s+(?:AS\s+)?([A-Za-z_][A-Za-z0-9_]*))?", RegexOptions.IgnoreCase)]
    private static partial Regex FromJoinTableRegex();

    [GeneratedRegex(@"\b([A-Za-z_][A-Za-z0-9_]*)\.([\[""`]?[A-Za-z_][A-Za-z0-9_]*[\]""`]?)")]
    private static partial Regex QualifiedColumnRegex();

    [GeneratedRegex(@"(?<!:):([A-Za-z_][A-Za-z0-9_]*)")]
    private static partial Regex ColonParamRegex();

    [GeneratedRegex(@"([\[""`]?[A-Za-z_][A-Za-z0-9_\.\]\""`]*)\s+IN\s*\(\s*:([A-Za-z_][A-Za-z0-9_]*)\s*\)", RegexOptions.IgnoreCase)]
    private static partial Regex InClauseParamRegex();
}
