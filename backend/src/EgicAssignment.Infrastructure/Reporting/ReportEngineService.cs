using System.Globalization;
using System.Text;
using System.Text.Json;
using EgicAssignment.Core.Interfaces;
using EgicAssignment.Core.Reporting;

namespace EgicAssignment.Infrastructure.Reporting;

public class ReportEngineService(
    DataSourceRegistry dataSourceRegistry,
    AiSummaryService aiSummaryService) : IReportEngineService
{
    private static readonly JsonSerializerOptions PrettyJson = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true
    };

    public async Task<IReadOnlyList<DataSourceSchemaDto>> GetDataSourcesAsync(CancellationToken cancellationToken = default)
    {
        var configured = dataSourceRegistry.GetConfiguredSources();
        var results = new List<DataSourceSchemaDto>();

        foreach (var source in configured)
        {
            try
            {
                var schema = await dataSourceRegistry.IntrospectSchemaAsync(source, cancellationToken);
                results.Add(schema);
            }
            catch (Exception ex)
            {
                results.Add(new DataSourceSchemaDto(
                    source.Name,
                    source.Type,
                    $"{source.Description} (Unavailable: {ex.Message})",
                    []));
            }
        }

        return results;
    }

    public async Task<PromptTemplateDto?> GetPromptTemplateAsync(
        string dataSourceName,
        CancellationToken cancellationToken = default)
    {
        var source = dataSourceRegistry.FindSource(dataSourceName);
        if (source is null)
        {
            return null;
        }

        var schema = await dataSourceRegistry.IntrospectSchemaAsync(source, cancellationToken);
        var dialect = schema.Type.Equals("sqlserver", StringComparison.OrdinalIgnoreCase)
            ? "Microsoft SQL Server (T-SQL)"
            : "SQLite / ANSI SQL";

        var schemaText = new StringBuilder();
        foreach (var table in schema.Tables)
        {
            var cols = string.Join(", ", table.Columns.Select(c => $"{c.Name} ({c.DataType})"));
            schemaText.AppendLine($"- Table `{table.TableName}`: {cols}");
        }

        var prompt = $$"""
            You are a SQL & Report Definition generator. Return ONLY a single valid JSON object (no explanations) matching the Report Definition contract below.

            Target Data Source Name: "{{schema.Name}}"
            SQL Dialect: {{dialect}}
            Available Tables and Exact Column Names (ONLY these tables and columns exist):
            {{schemaText.ToString().TrimEnd()}}

            Report Definition JSON Contract:
            {
              "name": "Report title (required)",
              "dataSource": "{{schema.Name}}",
              "query": "Single read-only SELECT statement using exact column names above and :paramName for parameters. For multiselect filters use `table.col IN (:paramName)`.",
              "parameters": [
                {
                  "name": "paramName",
                  "label": "Human label",
                  "type": "text | number | date | select | multiselect",
                  "optionsQuery": "Optional SELECT returning (value, label) for select/multiselect",
                  "default": "Optional default value (use \"all\" for multiselect to include all items)",
                  "required": false
                }
              ],
              "columns": [
                { "key": "exact_select_alias", "label": "Display Header", "type": "text | number | currency | date" }
              ],
              "filters": [
                { "column": "exact_select_alias", "operator": "contains | equals | starts_with | greater_than | less_than | between | before | after", "value": "initial value" }
              ],
              "sort": [
                { "column": "exact_select_alias", "direction": "asc | desc" }
              ],
              "totals": [
                { "column": "exact_select_alias", "function": "sum | avg | count | min | max", "groupBy": "optional_exact_select_alias" }
              ],
              "output": { "format": "screen | pdf | excel | csv", "aiSummary": true },
              "schedule": {
                "recipients": ["manager@example.com"],
                "subject": "Email subject",
                "runAt": "2026-12-07T09:00",
                "timeZone": "Africa/Cairo",
                "repeat": "once | daily | weekly"
              }
            }

            Strict Rules:
            1. Use ONLY a single read-only SELECT query. Never use INSERT, UPDATE, DELETE, DROP, comments (-- or /* */), or multiple statements (;).
            2. Every `key` in `columns` MUST exactly match an output column or `AS alias` in your `SELECT` clause.
            3. Every column referenced in `filters`, `sort`, `totals.column`, and `totals.groupBy` MUST exist in `columns`.
            4. Every `:paramName` in `query` MUST be defined in `parameters` with a matching `name`.

            User Report Request:
            [DESCRIBE THE REPORT YOU WANT HERE]
            """;

        return new PromptTemplateDto(schema.Name, schema, prompt);
    }

    public async Task<ValidateReportResponseDto> ValidateDefinitionAsync(
        string rawDefinition,
        CancellationToken cancellationToken = default)
    {
        var (def, errors) = ReportDataProcessor.ParseAndValidateStructure(rawDefinition);
        if (def is null)
        {
            return new ValidateReportResponseDto(
                false,
                null,
                null,
                errors,
                BuildAiCorrectionPrompt(rawDefinition, errors, null),
                null);
        }

        var source = string.IsNullOrWhiteSpace(def.DataSource)
            ? null
            : dataSourceRegistry.FindSource(def.DataSource);

        if (source is null)
        {
            var available = string.Join(", ", dataSourceRegistry.GetConfiguredSources().Select(s => s.Name));
            errors.Add(new ValidationFieldError(
                "dataSource",
                $"Data source '{def.DataSource}' is not configured. Available data sources: {available}."));

            return new ValidateReportResponseDto(
                false,
                def,
                null,
                errors,
                BuildAiCorrectionPrompt(rawDefinition, errors, null),
                null);
        }

        DataSourceSchemaDto schema;
        try
        {
            schema = await dataSourceRegistry.IntrospectSchemaAsync(source, cancellationToken);
        }
        catch (Exception ex)
        {
            errors.Add(new ValidationFieldError("dataSource", $"Could not connect to data source '{source.Name}': {ex.Message}"));
            return new ValidateReportResponseDto(false, def, null, errors, BuildAiCorrectionPrompt(rawDefinition, errors, null), null);
        }

        var whitelistedTables = schema.Tables.Select(t => t.TableName).ToList();
        var whitelistedColsByTable = schema.Tables.ToDictionary(
            t => t.TableName,
            t => t.Columns.Select(c => c.Name).ToHashSet(StringComparer.OrdinalIgnoreCase),
            StringComparer.OrdinalIgnoreCase);

        if (!string.IsNullOrWhiteSpace(def.Query))
        {
            var (isSafe, safetyErr, _) = SqlSafetyGuard.ValidateReadOnlySelect(
                def.Query,
                whitelistedTables,
                whitelistedColsByTable);

            if (!isSafe && safetyErr is not null)
            {
                errors.Add(new ValidationFieldError("query", safetyErr));
            }
            else
            {
                var queryParamNames = SqlSafetyGuard.ExtractNamedParameters(def.Query);
                var declaredParamSet = (def.Parameters ?? [])
                    .Select(p => p.Name)
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);

                foreach (var qp in queryParamNames)
                {
                    if (!declaredParamSet.Contains(qp))
                    {
                        errors.Add(new ValidationFieldError(
                            "parameters",
                            $"SQL query references parameter ':{qp}', which is missing from 'parameters'."));
                    }
                }
            }
        }

        var paramOptions = new Dictionary<string, IReadOnlyList<ParameterOptionItem>>(StringComparer.OrdinalIgnoreCase);
        if (def.Parameters is not null)
        {
            for (var i = 0; i < def.Parameters.Count; i++)
            {
                var p = def.Parameters[i];
                if (p.Options is { Count: > 0 })
                {
                    paramOptions[p.Name] = p.Options;
                    continue;
                }

                if (!string.IsNullOrWhiteSpace(p.OptionsQuery))
                {
                    var (optSafe, optErr, _) = SqlSafetyGuard.ValidateReadOnlySelect(
                        p.OptionsQuery,
                        whitelistedTables,
                        whitelistedColsByTable);

                    if (!optSafe)
                    {
                        errors.Add(new ValidationFieldError($"parameters[{i}].optionsQuery", optErr ?? "Invalid optionsQuery."));
                        continue;
                    }

                    try
                    {
                        var preparedOpt = SqlSafetyGuard.BindParameters(p.OptionsQuery, new Dictionary<string, object?>());
                        var (optCols, optRows, _) = await dataSourceRegistry.ExecuteQueryAsync(
                            source,
                            preparedOpt,
                            maxRowsOverride: 500,
                            cancellationToken: cancellationToken);

                        if (optCols.Count == 0)
                        {
                            errors.Add(new ValidationFieldError(
                                $"parameters[{i}].optionsQuery",
                                "optionsQuery must return at least 1 column."));
                            continue;
                        }

                        var valCol = optCols[0];
                        var lblCol = optCols.Count > 1 ? optCols[1] : optCols[0];
                        var items = optRows
                            .Select(r => new ParameterOptionItem(
                                Value: ReportDataProcessor.FormatCellText(r[valCol]),
                                Label: ReportDataProcessor.FormatCellText(r[lblCol])))
                            .Where(o => !string.IsNullOrWhiteSpace(o.Value))
                            .ToList();

                        paramOptions[p.Name] = items;
                    }
                    catch (Exception ex)
                    {
                        errors.Add(new ValidationFieldError(
                            $"parameters[{i}].optionsQuery",
                            $"optionsQuery failed to execute: {ex.Message}"));
                    }
                }
            }
        }

        // Dry-run main query (max 1 row) to verify SQL syntax & verify every declared column exists in SELECT output
        if (errors.All(e => e.Field is not ("query" or "parameters")))
        {
            try
            {
                var probeParams = ResolveParameterValues(def.Parameters, null, forValidationProbe: true);
                var prepared = SqlSafetyGuard.BindParameters(def.Query, probeParams.BoundValues);
                var (actualCols, _, _) = await dataSourceRegistry.ExecuteQueryAsync(
                    source,
                    prepared,
                    maxRowsOverride: 1,
                    cancellationToken: cancellationToken);

                var actualColSet = actualCols.ToHashSet(StringComparer.OrdinalIgnoreCase);
                for (var i = 0; i < def.Columns.Count; i++)
                {
                    var declaredKey = def.Columns[i].Key;
                    if (!string.IsNullOrWhiteSpace(declaredKey) && !actualColSet.Contains(declaredKey))
                    {
                        errors.Add(new ValidationFieldError(
                            $"columns[{i}].key",
                            $"Column '{declaredKey}' was not returned by the SELECT query. Query returned: {string.Join(", ", actualCols)}."));
                    }
                }
            }
            catch (Exception ex)
            {
                errors.Add(new ValidationFieldError("query", $"Query execution check failed: {ex.Message}"));
            }
        }

        if (errors.Count > 0)
        {
            return new ValidateReportResponseDto(
                false,
                def,
                null,
                errors,
                BuildAiCorrectionPrompt(rawDefinition, errors, schema),
                paramOptions);
        }

        var normalizedJson = JsonSerializer.Serialize(def, PrettyJson);
        return new ValidateReportResponseDto(
            true,
            def,
            normalizedJson,
            [],
            null,
            paramOptions);
    }

    public async Task<ReportExecutionResultDto> ExecuteReportAsync(
        ExecuteReportRequestDto request,
        CancellationToken cancellationToken = default)
    {
        var validation = await ValidateDefinitionAsync(request.RawDefinition, cancellationToken);
        if (!validation.IsValid || validation.NormalizedDefinition is null)
        {
            var combined = string.Join(" | ", validation.Errors.Select(e => $"{e.Field}: {e.Message}"));
            throw new ArgumentException($"Invalid Report Definition: {combined}");
        }

        var def = validation.NormalizedDefinition;
        var source = dataSourceRegistry.FindSource(def.DataSource)
                     ?? throw new ArgumentException($"Data source '{def.DataSource}' was not found.");

        var resolvedParams = ResolveParameterValues(def.Parameters, request.ParameterValues, forValidationProbe: false);
        var prepared = SqlSafetyGuard.BindParameters(def.Query, resolvedParams.BoundValues);

        var (_, rawRows, limitReached) = await dataSourceRegistry.ExecuteQueryAsync(
            source,
            prepared,
            maxRowsOverride: null,
            cancellationToken: cancellationToken);

        // Normalize row keys to match declared column keys' exact casing
        var normalizedRows = NormalizeRowColumnKeys(rawRows, def.Columns);

        var activeFilters = request.Filters ?? def.Filters ?? [];
        var filteredRows = ReportDataProcessor.ApplyFilters(normalizedRows, def.Columns, activeFilters);

        var activeSort = request.Sort is { Count: > 0 } ? request.Sort : def.Sort;
        var sortedRows = ReportDataProcessor.ApplySort(filteredRows, def.Columns, activeSort);

        var effectiveTotalsSpec = BuildEffectiveTotalsSpec(def, request.GroupBy);
        var calculatedTotals = ReportDataProcessor.CalculateTotals(
            sortedRows,
            def.Columns,
            effectiveTotalsSpec,
            request.GroupBy);

        var appliedFilterDescriptions = activeFilters
            .Where(f => !string.IsNullOrWhiteSpace(f.Column) && f.Value is not null)
            .Select(ReportDataProcessor.DescribeFilter)
            .ToList();

        var wantAiSummary = request.IncludeAiSummary ?? (def.Output?.AiSummary == true);
        string? aiSummary = null;
        string? aiProvider = null;

        if (wantAiSummary)
        {
            (aiSummary, aiProvider) = await aiSummaryService.GenerateSummaryAsync(
                def.Name,
                def.Columns,
                sortedRows,
                calculatedTotals,
                appliedFilterDescriptions,
                cancellationToken);
        }

        return new ReportExecutionResultDto(
            ReportName: def.Name,
            DataSource: def.DataSource,
            GeneratedAtUtc: DateTime.UtcNow,
            Columns: def.Columns,
            Rows: sortedRows,
            TotalQueryRows: normalizedRows.Count,
            FilteredRowCount: sortedRows.Count,
            RowLimitReached: limitReached,
            AppliedParameters: resolvedParams.DisplayValues,
            AppliedFilters: appliedFilterDescriptions,
            Totals: calculatedTotals,
            AiSummary: aiSummary,
            AiSummaryProvider: aiProvider);
    }

    public async Task<(byte[] Content, string ContentType, string FileName)> ExportReportAsync(
        ExportReportRequestDto request,
        CancellationToken cancellationToken = default)
    {
        var result = await ExecuteReportAsync(request, cancellationToken);
        return ReportExportBuilder.BuildExport(result, request.Format);
    }

    private static List<ReportTotalSpec>? BuildEffectiveTotalsSpec(ReportDefinition def, string? overrideGroupBy)
    {
        if (def.Totals is { Count: > 0 })
        {
            return def.Totals;
        }

        if (!string.IsNullOrWhiteSpace(overrideGroupBy))
        {
            var firstNumeric = def.Columns.FirstOrDefault(c => c.Type is "currency" or "number");
            if (firstNumeric is not null)
            {
                return
                [
                    new ReportTotalSpec
                    {
                        Column = firstNumeric.Key,
                        Function = "sum",
                        GroupBy = overrideGroupBy
                    }
                ];
            }
        }

        return def.Totals;
    }

    private static List<Dictionary<string, object?>> NormalizeRowColumnKeys(
        List<Dictionary<string, object?>> rows,
        List<ReportColumnDefinition> columns)
    {
        var result = new List<Dictionary<string, object?>>(rows.Count);
        foreach (var row in rows)
        {
            var mapped = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
            foreach (var col in columns)
            {
                mapped[col.Key] = ReportDataProcessor.GetCellValue(row, col.Key);
            }
            result.Add(mapped);
        }
        return result;
    }

    private static (Dictionary<string, object?> BoundValues, Dictionary<string, string> DisplayValues) ResolveParameterValues(
        List<ReportParameterDefinition>? definitions,
        Dictionary<string, JsonElement>? supplied,
        bool forValidationProbe)
    {
        var bound = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
        var display = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        if (definitions is null || definitions.Count == 0)
        {
            return (bound, display);
        }

        foreach (var param in definitions)
        {
            JsonElement? chosen = null;
            if (supplied is not null)
            {
                foreach (var kvp in supplied)
                {
                    if (kvp.Key.Equals(param.Name, StringComparison.OrdinalIgnoreCase))
                    {
                        chosen = kvp.Value;
                        break;
                    }
                }
            }

            chosen ??= param.Default;

            if (param.Type == "multiselect")
            {
                var listValues = ExtractMultiselectValues(chosen);
                if (listValues.Count == 0 || listValues.Any(v => v.Equals("all", StringComparison.OrdinalIgnoreCase)))
                {
                    if (param.Required && !forValidationProbe && listValues.Count == 0)
                    {
                        throw new ArgumentException($"Parameter '{param.Label}' ({param.Name}) is required.");
                    }
                    bound[param.Name] = "all";
                    display[param.Name] = "all";
                }
                else
                {
                    var typedList = listValues
                        .Select(v => long.TryParse(v, NumberStyles.Integer, CultureInfo.InvariantCulture, out var l) ? (object?)l : v)
                        .ToList();
                    bound[param.Name] = typedList;
                    display[param.Name] = string.Join(", ", listValues);
                }
                continue;
            }

            var rawText = chosen is { } el ? ReportDataProcessor.JsonElementToString(el).Trim() : string.Empty;

            if (string.IsNullOrEmpty(rawText))
            {
                if (forValidationProbe)
                {
                    bound[param.Name] = param.Type switch
                    {
                        "number" => 0,
                        "date" => "2000-01-01",
                        _ => string.Empty
                    };
                    continue;
                }

                if (param.Required)
                {
                    throw new ArgumentException($"Parameter '{param.Label}' ({param.Name}) is required.");
                }

                bound[param.Name] = null;
                display[param.Name] = "(empty)";
                continue;
            }

            if (param.Type == "number")
            {
                if (!decimal.TryParse(rawText, NumberStyles.Any, CultureInfo.InvariantCulture, out var dec))
                {
                    throw new ArgumentException($"Parameter '{param.Name}' expects a valid number (received '{rawText}').");
                }
                bound[param.Name] = dec % 1 == 0 ? (long)dec : dec;
                display[param.Name] = rawText;
            }
            else if (param.Type == "date")
            {
                if (!DateTime.TryParse(rawText, CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt))
                {
                    throw new ArgumentException($"Parameter '{param.Name}' expects a valid date YYYY-MM-DD (received '{rawText}').");
                }
                var iso = dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                bound[param.Name] = iso;
                display[param.Name] = iso;
            }
            else
            {
                bound[param.Name] = rawText;
                display[param.Name] = rawText;
            }
        }

        return (bound, display);
    }

    private static List<string> ExtractMultiselectValues(JsonElement? el)
    {
        if (el is null || el.Value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
        {
            return [];
        }

        if (el.Value.ValueKind == JsonValueKind.Array)
        {
            return el.Value.EnumerateArray()
                .Select(ReportDataProcessor.JsonElementToString)
                .Where(s => !string.IsNullOrWhiteSpace(s))
                .ToList();
        }

        var single = ReportDataProcessor.JsonElementToString(el.Value).Trim();
        return string.IsNullOrWhiteSpace(single) ? [] : [single];
    }

    private static string BuildAiCorrectionPrompt(
        string originalInput,
        IReadOnlyList<ValidationFieldError> errors,
        DataSourceSchemaDto? schema)
    {
        var sb = new StringBuilder();
        sb.AppendLine("The Report Definition JSON you generated failed validation with the following errors:");
        foreach (var err in errors)
        {
            sb.AppendLine($"- Field `{err.Field}`: {err.Message}");
        }

        if (schema is not null && schema.Tables.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine($"Valid schema for dataSource \"{schema.Name}\" ({schema.Type}):");
            foreach (var t in schema.Tables)
            {
                sb.AppendLine($"- {t.TableName}: {string.Join(", ", t.Columns.Select(c => $"{c.Name} ({c.DataType})"))}");
            }
        }

        sb.AppendLine();
        sb.AppendLine("Original Report Definition:");
        sb.AppendLine("```json");
        sb.AppendLine(ReportDataProcessor.StripMarkdownCodeFences(originalInput));
        sb.AppendLine("```");
        sb.AppendLine();
        sb.AppendLine("Please fix all listed validation errors and return ONLY the corrected Report Definition JSON.");
        return sb.ToString();
    }
}
