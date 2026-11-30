using System.Globalization;
using System.Text.Json;

namespace EgicAssignment.Core.Reporting;

public static class ReportDataProcessor
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true
    };

    public static string StripMarkdownCodeFences(string rawText)
    {
        if (string.IsNullOrWhiteSpace(rawText))
        {
            return string.Empty;
        }

        var trimmed = rawText.Trim();

        // Strip ```json ... ``` fences even when surrounded by AI explanation prose
        var fenceStart = trimmed.IndexOf("```", StringComparison.Ordinal);
        if (fenceStart >= 0)
        {
            var afterOpening = trimmed[(fenceStart + 3)..];
            var newlineIdx = afterOpening.IndexOf('\n');
            if (newlineIdx >= 0)
            {
                afterOpening = afterOpening[(newlineIdx + 1)..];
            }

            var closingFence = afterOpening.LastIndexOf("```", StringComparison.Ordinal);
            if (closingFence >= 0)
            {
                return afterOpening[..closingFence].Trim();
            }
        }

        var firstBrace = trimmed.IndexOf('{');
        var lastBrace = trimmed.LastIndexOf('}');
        if (firstBrace >= 0 && lastBrace > firstBrace)
        {
            return trimmed[firstBrace..(lastBrace + 1)].Trim();
        }

        return trimmed;
    }

    public static (ReportDefinition? Definition, List<ValidationFieldError> Errors) ParseAndValidateStructure(string rawInput)
    {
        var errors = new List<ValidationFieldError>();
        var cleaned = StripMarkdownCodeFences(rawInput);

        if (string.IsNullOrWhiteSpace(cleaned))
        {
            errors.Add(new ValidationFieldError("definition", "Report Definition JSON is empty."));
            return (null, errors);
        }

        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(cleaned, new JsonDocumentOptions
            {
                AllowTrailingCommas = true,
                CommentHandling = JsonCommentHandling.Skip
            });
        }
        catch (JsonException ex)
        {
            errors.Add(new ValidationFieldError("json", $"Invalid JSON syntax at line {(ex.LineNumber ?? 0) + 1}: {ex.Message}"));
            return (null, errors);
        }

        using (doc)
        {
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                errors.Add(new ValidationFieldError("definition", "Root JSON element must be an object."));
                return (null, errors);
            }

            ReportDefinition? def;
            try
            {
                def = JsonSerializer.Deserialize<ReportDefinition>(cleaned, JsonOpts);
            }
            catch (JsonException ex)
            {
                var field = string.IsNullOrWhiteSpace(ex.Path) ? "json" : ex.Path.TrimStart('$', '.');
                errors.Add(new ValidationFieldError(field, $"Failed to parse field '{field}': {ex.Message}"));
                return (null, errors);
            }

            if (def is null)
            {
                errors.Add(new ValidationFieldError("definition", "Could not deserialize Report Definition."));
                return (null, errors);
            }

            if (string.IsNullOrWhiteSpace(def.Name))
            {
                errors.Add(new ValidationFieldError("name", "Field 'name' (report title) is required."));
            }

            if (string.IsNullOrWhiteSpace(def.DataSource))
            {
                errors.Add(new ValidationFieldError("dataSource", "Field 'dataSource' is required."));
            }

            if (string.IsNullOrWhiteSpace(def.Query))
            {
                errors.Add(new ValidationFieldError("query", "Field 'query' is required."));
            }

            if (def.Columns is null || def.Columns.Count == 0)
            {
                errors.Add(new ValidationFieldError("columns", "At least one column definition is required in 'columns'."));
                return (def, errors);
            }

            var validColumnTypes = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "text", "number", "currency", "date"
            };

            var declaredCols = new Dictionary<string, ReportColumnDefinition>(StringComparer.OrdinalIgnoreCase);
            for (var i = 0; i < def.Columns.Count; i++)
            {
                var col = def.Columns[i];
                if (string.IsNullOrWhiteSpace(col.Key))
                {
                    errors.Add(new ValidationFieldError($"columns[{i}].key", "Column 'key' is required."));
                    continue;
                }

                if (string.IsNullOrWhiteSpace(col.Label))
                {
                    col.Label = col.Key;
                }

                col.Type = (col.Type ?? "text").Trim().ToLowerInvariant();
                if (!validColumnTypes.Contains(col.Type))
                {
                    errors.Add(new ValidationFieldError(
                        $"columns[{i}].type",
                        $"Unsupported column type '{col.Type}'. Expected one of: text, number, currency, date."));
                }

                declaredCols[col.Key] = col;
            }

            var validParamTypes = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "text", "number", "date", "select", "multiselect"
            };

            if (def.Parameters is not null)
            {
                for (var i = 0; i < def.Parameters.Count; i++)
                {
                    var p = def.Parameters[i];
                    if (string.IsNullOrWhiteSpace(p.Name))
                    {
                        errors.Add(new ValidationFieldError($"parameters[{i}].name", "Parameter 'name' is required."));
                    }

                    if (string.IsNullOrWhiteSpace(p.Label))
                    {
                        p.Label = p.Name;
                    }

                    p.Type = (p.Type ?? "text").Trim().ToLowerInvariant();
                    if (!validParamTypes.Contains(p.Type))
                    {
                        errors.Add(new ValidationFieldError(
                            $"parameters[{i}].type",
                            $"Unsupported parameter type '{p.Type}'. Expected: text, number, date, select, multiselect."));
                        continue;
                    }

                    if (p.Default is { } defElem &&
                        defElem.ValueKind != JsonValueKind.Null &&
                        defElem.ValueKind != JsonValueKind.Undefined)
                    {
                        if (p.Type == "number" && !TryExtractDecimal(defElem, out _))
                        {
                            errors.Add(new ValidationFieldError(
                                $"parameters[{i}].default",
                                $"Default value for parameter '{p.Name}' does not match declared type 'number'."));
                        }
                        else if (p.Type == "date" && !TryExtractDate(defElem, out _))
                        {
                            errors.Add(new ValidationFieldError(
                                $"parameters[{i}].default",
                                $"Default value for parameter '{p.Name}' does not match declared type 'date' (expected YYYY-MM-DD)."));
                        }
                    }
                }
            }

            if (def.Filters is not null)
            {
                for (var i = 0; i < def.Filters.Count; i++)
                {
                    var f = def.Filters[i];
                    if (string.IsNullOrWhiteSpace(f.Column) || !declaredCols.TryGetValue(f.Column, out var targetCol))
                    {
                        errors.Add(new ValidationFieldError(
                            $"filters[{i}].column",
                            $"Filter column '{f.Column}' does not match any key in 'columns' ({string.Join(", ", declaredCols.Keys)})."));
                        continue;
                    }

                    var normOp = NormalizeOperator(f.Operator);
                    if (!IsOperatorValidForColumnType(normOp, targetCol.Type))
                    {
                        errors.Add(new ValidationFieldError(
                            $"filters[{i}].operator",
                            $"Operator '{f.Operator}' is not valid for column '{targetCol.Key}' of type '{targetCol.Type}'."));
                    }
                }
            }

            if (def.Sort is not null)
            {
                for (var i = 0; i < def.Sort.Count; i++)
                {
                    var s = def.Sort[i];
                    if (string.IsNullOrWhiteSpace(s.Column) || !declaredCols.ContainsKey(s.Column))
                    {
                        errors.Add(new ValidationFieldError(
                            $"sort[{i}].column",
                            $"Sort column '{s.Column}' does not match any key in 'columns'."));
                    }

                    s.Direction = (s.Direction ?? "asc").Trim().ToLowerInvariant();
                    if (s.Direction is not ("asc" or "desc"))
                    {
                        errors.Add(new ValidationFieldError(
                            $"sort[{i}].direction",
                            $"Sort direction '{s.Direction}' must be 'asc' or 'desc'."));
                    }
                }
            }

            var validTotalFuncs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "sum", "avg", "count", "min", "max"
            };

            if (def.Totals is not null)
            {
                for (var i = 0; i < def.Totals.Count; i++)
                {
                    var t = def.Totals[i];
                    if (string.IsNullOrWhiteSpace(t.Column) || !declaredCols.ContainsKey(t.Column))
                    {
                        errors.Add(new ValidationFieldError(
                            $"totals[{i}].column",
                            $"Totals column '{t.Column}' does not match any key in 'columns'."));
                    }

                    t.Function = (t.Function ?? "sum").Trim().ToLowerInvariant();
                    if (!validTotalFuncs.Contains(t.Function))
                    {
                        errors.Add(new ValidationFieldError(
                            $"totals[{i}].function",
                            $"Totals function '{t.Function}' must be one of: sum, avg, count, min, max."));
                    }

                    if (!string.IsNullOrWhiteSpace(t.GroupBy) && !declaredCols.ContainsKey(t.GroupBy))
                    {
                        errors.Add(new ValidationFieldError(
                            $"totals[{i}].groupBy",
                            $"Totals groupBy column '{t.GroupBy}' does not match any key in 'columns'."));
                    }
                }
            }

            if (def.Output is not null)
            {
                def.Output.Format = (def.Output.Format ?? "screen").Trim().ToLowerInvariant();
                if (def.Output.Format is not ("screen" or "pdf" or "excel" or "csv"))
                {
                    errors.Add(new ValidationFieldError(
                        "output.format",
                        $"Output format '{def.Output.Format}' must be one of: screen, pdf, excel, csv."));
                }
            }

            if (def.Schedule is not null)
            {
                def.Schedule.Repeat = (def.Schedule.Repeat ?? "once").Trim().ToLowerInvariant();
                if (def.Schedule.Repeat is not ("once" or "daily" or "weekly"))
                {
                    errors.Add(new ValidationFieldError(
                        "schedule.repeat",
                        $"Schedule repeat '{def.Schedule.Repeat}' must be 'once', 'daily', or 'weekly'."));
                }
            }

            return (def, errors);
        }
    }

    public static string NormalizeOperator(string? rawOp)
    {
        return (rawOp ?? string.Empty).Trim().ToLowerInvariant() switch
        {
            "contains" or "like" => "contains",
            "equals" or "eq" or "=" or "==" => "equals",
            "starts with" or "starts_with" or "startswith" => "starts_with",
            "greater than" or "greater_than" or "gt" or ">" or ">=" => "greater_than",
            "less than" or "less_than" or "lt" or "<" or "<=" => "less_than",
            "between" or "range" => "between",
            "before" => "before",
            "after" => "after",
            _ => (rawOp ?? string.Empty).Trim().ToLowerInvariant()
        };
    }

    public static bool IsOperatorValidForColumnType(string normalizedOp, string columnType)
    {
        return columnType.ToLowerInvariant() switch
        {
            "text" => normalizedOp is "contains" or "equals" or "starts_with",
            "number" or "currency" => normalizedOp is "equals" or "greater_than" or "less_than" or "between",
            "date" => normalizedOp is "before" or "after" or "between" or "equals",
            _ => false
        };
    }

    public static List<Dictionary<string, object?>> ApplyFilters(
        IReadOnlyList<Dictionary<string, object?>> rows,
        IReadOnlyList<ReportColumnDefinition> columns,
        IReadOnlyList<ReportFilterSpec>? filters)
    {
        if (filters is null || filters.Count == 0)
        {
            return rows.ToList();
        }

        var colMap = columns.ToDictionary(c => c.Key, StringComparer.OrdinalIgnoreCase);
        var activeFilters = filters
            .Where(f => !string.IsNullOrWhiteSpace(f.Column) && colMap.ContainsKey(f.Column) && HasFilterValue(f))
            .ToList();

        if (activeFilters.Count == 0)
        {
            return rows.ToList();
        }

        return rows.Where(row => activeFilters.All(f => MatchesFilter(row, colMap[f.Column], f))).ToList();
    }

    public static List<Dictionary<string, object?>> ApplySort(
        List<Dictionary<string, object?>> rows,
        IReadOnlyList<ReportColumnDefinition> columns,
        IReadOnlyList<ReportSortSpec>? sorts)
    {
        if (sorts is null || sorts.Count == 0 || rows.Count <= 1)
        {
            return rows;
        }

        var colMap = columns.ToDictionary(c => c.Key, StringComparer.OrdinalIgnoreCase);
        IOrderedEnumerable<Dictionary<string, object?>>? ordered = null;

        foreach (var sort in sorts)
        {
            if (!colMap.TryGetValue(sort.Column, out var colDef))
            {
                continue;
            }

            var desc = sort.Direction.Equals("desc", StringComparison.OrdinalIgnoreCase);
            int CompareRow(Dictionary<string, object?> a, Dictionary<string, object?> b)
            {
                var va = GetCellValue(a, colDef.Key);
                var vb = GetCellValue(b, colDef.Key);
                var cmp = CompareValues(va, vb, colDef.Type);
                return desc ? -cmp : cmp;
            }

            var comparer = Comparer<Dictionary<string, object?>>.Create(CompareRow);
            ordered = ordered is null
                ? rows.OrderBy(r => r, comparer)
                : ordered.ThenBy(r => r, comparer);
        }

        return ordered?.ToList() ?? rows;
    }

    public static List<CalculatedTotalResult> CalculateTotals(
        IReadOnlyList<Dictionary<string, object?>> filteredRows,
        IReadOnlyList<ReportColumnDefinition> columns,
        IReadOnlyList<ReportTotalSpec>? totals,
        string? overrideGroupBy = null)
    {
        if (totals is null || totals.Count == 0)
        {
            return [];
        }

        var colMap = columns.ToDictionary(c => c.Key, StringComparer.OrdinalIgnoreCase);
        var results = new List<CalculatedTotalResult>();

        foreach (var spec in totals)
        {
            if (!colMap.TryGetValue(spec.Column, out var targetCol))
            {
                continue;
            }

            var func = spec.Function.Trim().ToLowerInvariant();
            var grandValue = AggregateValues(filteredRows, targetCol.Key, func);

            var effectiveGroupBy = !string.IsNullOrWhiteSpace(overrideGroupBy)
                ? overrideGroupBy
                : spec.GroupBy;

            List<GroupedTotalItem>? grouped = null;
            if (!string.IsNullOrWhiteSpace(effectiveGroupBy) && colMap.ContainsKey(effectiveGroupBy))
            {
                grouped = filteredRows
                    .GroupBy(r => FormatCellText(GetCellValue(r, effectiveGroupBy)) is { Length: > 0 } g ? g : "(Empty)")
                    .Select(g => new GroupedTotalItem(
                        GroupKey: g.Key,
                        Value: AggregateValues(g.ToList(), targetCol.Key, func),
                        Count: g.Count()))
                    .OrderByDescending(g => g.Value ?? 0m)
                    .ToList();
            }

            results.Add(new CalculatedTotalResult(
                Column: targetCol.Key,
                ColumnLabel: targetCol.Label,
                Function: func,
                Value: grandValue,
                GroupBy: effectiveGroupBy,
                Groups: grouped));
        }

        return results;
    }

    public static string DescribeFilter(ReportFilterSpec filter)
    {
        var op = NormalizeOperator(filter.Operator).Replace('_', ' ');
        var (v1, v2) = ExtractFilterStrings(filter);
        return op == "between"
            ? $"{filter.Column} between '{v1}' and '{v2}'"
            : $"{filter.Column} {op} '{v1}'";
    }

    private static decimal? AggregateValues(
        IReadOnlyList<Dictionary<string, object?>> rows,
        string colKey,
        string func)
    {
        if (func == "count")
        {
            return rows.Count(r => GetCellValue(r, colKey) is not null);
        }

        var nums = new List<decimal>();
        foreach (var row in rows)
        {
            if (TryConvertObjectToDecimal(GetCellValue(row, colKey), out var d))
            {
                nums.Add(d);
            }
        }

        if (nums.Count == 0)
        {
            return func == "sum" ? 0m : null;
        }

        return func switch
        {
            "sum" => decimal.Round(nums.Sum(), 2),
            "avg" => decimal.Round(nums.Average(), 2),
            "min" => decimal.Round(nums.Min(), 2),
            "max" => decimal.Round(nums.Max(), 2),
            _ => null
        };
    }

    private static bool HasFilterValue(ReportFilterSpec f)
    {
        var (v1, v2) = ExtractFilterStrings(f);
        var op = NormalizeOperator(f.Operator);
        return op == "between"
            ? !string.IsNullOrWhiteSpace(v1) && !string.IsNullOrWhiteSpace(v2)
            : !string.IsNullOrWhiteSpace(v1);
    }

    private static (string V1, string V2) ExtractFilterStrings(ReportFilterSpec f)
    {
        var v1 = string.Empty;
        var v2 = string.Empty;

        if (f.Value is { } val)
        {
            if (val.ValueKind == JsonValueKind.Array)
            {
                var arr = val.EnumerateArray().ToList();
                if (arr.Count > 0) v1 = JsonElementToString(arr[0]);
                if (arr.Count > 1) v2 = JsonElementToString(arr[1]);
            }
            else if (val.ValueKind == JsonValueKind.Object)
            {
                if (val.TryGetProperty("from", out var fromEl)) v1 = JsonElementToString(fromEl);
                else if (val.TryGetProperty("min", out var minEl)) v1 = JsonElementToString(minEl);
                if (val.TryGetProperty("to", out var toEl)) v2 = JsonElementToString(toEl);
                else if (val.TryGetProperty("max", out var maxEl)) v2 = JsonElementToString(maxEl);
            }
            else
            {
                v1 = JsonElementToString(val);
            }
        }

        if (string.IsNullOrWhiteSpace(v2) && f.ValueTo is { } valTo)
        {
            v2 = JsonElementToString(valTo);
        }

        if (string.IsNullOrWhiteSpace(v2) && NormalizeOperator(f.Operator) == "between" && v1.Contains(','))
        {
            var parts = v1.Split(',', 2, StringSplitOptions.TrimEntries);
            v1 = parts[0];
            v2 = parts[1];
        }

        return (v1.Trim(), v2.Trim());
    }

    private static bool MatchesFilter(
        Dictionary<string, object?> row,
        ReportColumnDefinition col,
        ReportFilterSpec filter)
    {
        var cell = GetCellValue(row, col.Key);
        if (cell is null)
        {
            return false;
        }

        var op = NormalizeOperator(filter.Operator);
        var (v1, v2) = ExtractFilterStrings(filter);
        var type = col.Type.ToLowerInvariant();

        if (type is "number" or "currency")
        {
            if (!TryConvertObjectToDecimal(cell, out var cellNum) ||
                !decimal.TryParse(v1, NumberStyles.Any, CultureInfo.InvariantCulture, out var target1))
            {
                return false;
            }

            return op switch
            {
                "equals" => cellNum == target1,
                "greater_than" => cellNum > target1,
                "less_than" => cellNum < target1,
                "between" => decimal.TryParse(v2, NumberStyles.Any, CultureInfo.InvariantCulture, out var target2) &&
                             cellNum >= Math.Min(target1, target2) &&
                             cellNum <= Math.Max(target1, target2),
                _ => true
            };
        }

        if (type == "date")
        {
            if (!TryConvertObjectToDate(cell, out var cellDate) ||
                !DateTime.TryParse(v1, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var d1))
            {
                return false;
            }

            var cd = cellDate.Date;
            return op switch
            {
                "equals" => cd == d1.Date,
                "before" => cd < d1.Date,
                "after" => cd > d1.Date,
                "between" => DateTime.TryParse(v2, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var d2) &&
                             cd >= (d1.Date <= d2.Date ? d1.Date : d2.Date) &&
                             cd <= (d1.Date <= d2.Date ? d2.Date : d1.Date),
                _ => true
            };
        }

        var cellText = FormatCellText(cell);
        return op switch
        {
            "contains" => cellText.Contains(v1, StringComparison.OrdinalIgnoreCase),
            "equals" => cellText.Equals(v1, StringComparison.OrdinalIgnoreCase),
            "starts_with" => cellText.StartsWith(v1, StringComparison.OrdinalIgnoreCase),
            _ => true
        };
    }

    public static object? GetCellValue(Dictionary<string, object?> row, string key)
    {
        if (row.TryGetValue(key, out var exact))
        {
            return exact;
        }

        foreach (var kvp in row)
        {
            if (kvp.Key.Equals(key, StringComparison.OrdinalIgnoreCase))
            {
                return kvp.Value;
            }
        }

        return null;
    }

    public static string FormatCellText(object? value) =>
        value switch
        {
            null => string.Empty,
            DateTime dt => dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            DateTimeOffset dto => dto.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            decimal dec => dec.ToString("0.##", CultureInfo.InvariantCulture),
            double dbl => dbl.ToString("0.##", CultureInfo.InvariantCulture),
            float flt => flt.ToString("0.##", CultureInfo.InvariantCulture),
            _ => Convert.ToString(value, CultureInfo.InvariantCulture) ?? string.Empty
        };

    private static int CompareValues(object? a, object? b, string colType)
    {
        if (a is null && b is null) return 0;
        if (a is null) return -1;
        if (b is null) return 1;

        if (colType is "number" or "currency" &&
            TryConvertObjectToDecimal(a, out var da) &&
            TryConvertObjectToDecimal(b, out var db))
        {
            return da.CompareTo(db);
        }

        if (colType == "date" &&
            TryConvertObjectToDate(a, out var dta) &&
            TryConvertObjectToDate(b, out var dtb))
        {
            return dta.CompareTo(dtb);
        }

        return string.Compare(FormatCellText(a), FormatCellText(b), StringComparison.OrdinalIgnoreCase);
    }

    public static bool TryConvertObjectToDecimal(object? val, out decimal result)
    {
        switch (val)
        {
            case null:
                result = 0;
                return false;
            case decimal d:
                result = d;
                return true;
            case int i:
                result = i;
                return true;
            case long l:
                result = l;
                return true;
            case double dbl when !double.IsNaN(dbl) && !double.IsInfinity(dbl):
                result = Convert.ToDecimal(dbl);
                return true;
            case float flt when !float.IsNaN(flt) && !float.IsInfinity(flt):
                result = Convert.ToDecimal(flt);
                return true;
            default:
                return decimal.TryParse(
                    Convert.ToString(val, CultureInfo.InvariantCulture),
                    NumberStyles.Any,
                    CultureInfo.InvariantCulture,
                    out result);
        }
    }

    public static bool TryConvertObjectToDate(object? val, out DateTime result)
    {
        switch (val)
        {
            case DateTime dt:
                result = dt;
                return true;
            case DateTimeOffset dto:
                result = dto.DateTime;
                return true;
            case DateOnly dOnly:
                result = dOnly.ToDateTime(TimeOnly.MinValue);
                return true;
            default:
                return DateTime.TryParse(
                    Convert.ToString(val, CultureInfo.InvariantCulture),
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeLocal,
                    out result);
        }
    }

    public static string JsonElementToString(JsonElement el) =>
        el.ValueKind switch
        {
            JsonValueKind.String => el.GetString() ?? string.Empty,
            JsonValueKind.Number => el.GetRawText(),
            JsonValueKind.True => "true",
            JsonValueKind.False => "false",
            _ => string.Empty
        };

    private static bool TryExtractDecimal(JsonElement el, out decimal value)
    {
        if (el.ValueKind == JsonValueKind.Number && el.TryGetDecimal(out value))
        {
            return true;
        }
        if (el.ValueKind == JsonValueKind.String)
        {
            return decimal.TryParse(el.GetString(), NumberStyles.Any, CultureInfo.InvariantCulture, out value);
        }
        value = 0;
        return false;
    }

    private static bool TryExtractDate(JsonElement el, out DateTime value)
    {
        if (el.ValueKind == JsonValueKind.String)
        {
            return DateTime.TryParse(el.GetString(), CultureInfo.InvariantCulture, DateTimeStyles.None, out value);
        }
        value = default;
        return false;
    }
}
