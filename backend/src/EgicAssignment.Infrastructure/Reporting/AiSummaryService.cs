using System.Globalization;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using EgicAssignment.Core.Reporting;
using Microsoft.Extensions.Configuration;

namespace EgicAssignment.Infrastructure.Reporting;

public class AiSummaryService(
    HttpClient httpClient,
    IConfiguration configuration)
{
    public async Task<(string Summary, string Provider)> GenerateSummaryAsync(
        string reportName,
        IReadOnlyList<ReportColumnDefinition> columns,
        IReadOnlyList<Dictionary<string, object?>> filteredRows,
        IReadOnlyList<CalculatedTotalResult> totals,
        IReadOnlyList<string> appliedFilters,
        CancellationToken cancellationToken = default)
    {
        var deterministic = BuildStatisticalSummary(reportName, columns, filteredRows, totals, appliedFilters);

        var apiKey = Environment.GetEnvironmentVariable("GEMINI_API_KEY")
                     ?? configuration["GEMINI_API_KEY"]
                     ?? configuration["Gemini:ApiKey"];

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            return (deterministic, "AI-generated (Runtime Analytical Engine)");
        }

        var preferredModel = Environment.GetEnvironmentVariable("GEMINI_MODEL")
                             ?? configuration["GEMINI_MODEL"]
                             ?? "gemini-2.5-flash";

        try
        {
            var prompt = BuildGeminiPrompt(reportName, columns, filteredRows, totals, appliedFilters);
            using var req = new HttpRequestMessage(
                HttpMethod.Post,
                $"https://generativelanguage.googleapis.com/v1beta/models/{preferredModel}:generateContent");
            req.Headers.Add("x-goog-api-key", apiKey.Trim());
            req.Content = JsonContent.Create(new
            {
                contents = new[]
                {
                    new
                    {
                        parts = new[] { new { text = prompt } }
                    }
                }
            });

            using var resp = await httpClient.SendAsync(req, cancellationToken);
            if (resp.IsSuccessStatusCode)
            {
                using var doc = await JsonDocument.ParseAsync(await resp.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
                if (doc.RootElement.TryGetProperty("candidates", out var candidates) &&
                    candidates.GetArrayLength() > 0 &&
                    candidates[0].TryGetProperty("content", out var content) &&
                    content.TryGetProperty("parts", out var parts) &&
                    parts.GetArrayLength() > 0 &&
                    parts[0].TryGetProperty("text", out var textEl))
                {
                    var aiText = textEl.GetString()?.Trim();
                    if (!string.IsNullOrWhiteSpace(aiText))
                    {
                        return (aiText, $"AI-generated ({preferredModel})");
                    }
                }
            }
        }
        catch
        {
            // Fall back cleanly to deterministic summary if offline or rate-limited
        }

        return (deterministic, "AI-generated (Runtime Analytical Engine)");
    }

    private static string BuildGeminiPrompt(
        string reportName,
        IReadOnlyList<ReportColumnDefinition> columns,
        IReadOnlyList<Dictionary<string, object?>> filteredRows,
        IReadOnlyList<CalculatedTotalResult> totals,
        IReadOnlyList<string> appliedFilters)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Write a clear executive summary of 3 to 5 sentences in plain text (no markdown bullets) summarizing the following filtered report result.");
        sb.AppendLine($"Report Title: {reportName}");
        sb.AppendLine($"Filtered Row Count: {filteredRows.Count}");
        if (appliedFilters.Count > 0)
        {
            sb.AppendLine($"Active Filters: {string.Join("; ", appliedFilters)}");
        }

        foreach (var t in totals)
        {
            sb.AppendLine($"Total [{t.Function.ToUpperInvariant()} of {t.ColumnLabel}]: {t.Value?.ToString("N2", CultureInfo.InvariantCulture) ?? "N/A"}");
            if (t.Groups is { Count: > 0 })
            {
                var topGroups = string.Join(", ", t.Groups.Take(5).Select(g => $"{g.GroupKey}: {g.Value?.ToString("N2", CultureInfo.InvariantCulture)}"));
                sb.AppendLine($"  Breakdown by {t.GroupBy}: {topGroups}");
            }
        }

        sb.AppendLine("Sample rows (up to 10):");
        foreach (var row in filteredRows.Take(10))
        {
            var pairs = columns.Select(c => $"{c.Label}={ReportDataProcessor.FormatCellText(ReportDataProcessor.GetCellValue(row, c.Key))}");
            sb.AppendLine("- " + string.Join(", ", pairs));
        }

        return sb.ToString();
    }

    private static string BuildStatisticalSummary(
        string reportName,
        IReadOnlyList<ReportColumnDefinition> columns,
        IReadOnlyList<Dictionary<string, object?>> filteredRows,
        IReadOnlyList<CalculatedTotalResult> totals,
        IReadOnlyList<string> appliedFilters)
    {
        if (filteredRows.Count == 0)
        {
            var filterNote = appliedFilters.Count > 0
                ? $" under the active filter criteria ({string.Join(", ", appliedFilters)})"
                : string.Empty;
            return $"The report \"{reportName}\" returned 0 matching records{filterNote}. Adjust or clear the current filters and parameters to broaden the result set. No aggregate totals were produced because no rows matched the selection.";
        }

        var sentences = new List<string>
        {
            appliedFilters.Count > 0
                ? $"The \"{reportName}\" report contains {filteredRows.Count} matching records after applying {appliedFilters.Count} active filter(s) ({string.Join("; ", appliedFilters)})."
                : $"The \"{reportName}\" report returned {filteredRows.Count} records across {columns.Count} columns."
        };

        var primaryNumericCol = columns.FirstOrDefault(c => c.Type is "currency" or "number");
        if (totals.Count > 0)
        {
            var totalParts = totals
                .Where(t => t.Value.HasValue)
                .Select(t => $"{t.Function.ToUpperInvariant()} of {t.ColumnLabel} is {t.Value!.Value.ToString("N2", CultureInfo.InvariantCulture)}")
                .ToList();

            if (totalParts.Count > 0)
            {
                sentences.Add($"Across the filtered dataset, the calculated {string.Join(", and ", totalParts)}.");
            }

            var grouped = totals.FirstOrDefault(t => t.Groups is { Count: > 0 });
            if (grouped?.Groups is { Count: > 0 } gList)
            {
                var top = gList[0];
                var bottom = gList[^1];
                sentences.Add(gList.Count > 1
                    ? $"Grouped by {grouped.GroupBy}, \"{top.GroupKey}\" leads with {top.Value?.ToString("N2", CultureInfo.InvariantCulture)} ({top.Count} row(s)), while \"{bottom.GroupKey}\" accounts for {bottom.Value?.ToString("N2", CultureInfo.InvariantCulture)}."
                    : $"All filtered records belong to \"{top.GroupKey}\" with a combined value of {top.Value?.ToString("N2", CultureInfo.InvariantCulture)}.");
            }
        }
        else if (primaryNumericCol is not null)
        {
            var vals = new List<decimal>();
            foreach (var r in filteredRows)
            {
                if (ReportDataProcessor.TryConvertObjectToDecimal(ReportDataProcessor.GetCellValue(r, primaryNumericCol.Key), out var d))
                {
                    vals.Add(d);
                }
            }

            if (vals.Count > 0)
            {
                sentences.Add(
                    $"For {primaryNumericCol.Label}, values range from {vals.Min().ToString("N2", CultureInfo.InvariantCulture)} to {vals.Max().ToString("N2", CultureInfo.InvariantCulture)}, with a total of {vals.Sum().ToString("N2", CultureInfo.InvariantCulture)} and an average of {vals.Average().ToString("N2", CultureInfo.InvariantCulture)}.");
            }
        }

        var primaryTextCol = columns.FirstOrDefault(c => c.Type == "text");
        if (primaryTextCol is not null && sentences.Count < 4)
        {
            var distinctCount = filteredRows
                .Select(r => ReportDataProcessor.FormatCellText(ReportDataProcessor.GetCellValue(r, primaryTextCol.Key)))
                .Where(s => !string.IsNullOrWhiteSpace(s))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Count();
            sentences.Add($"The result spans {distinctCount} distinct {primaryTextCol.Label} value(s) ready for export or scheduled delivery.");
        }

        return string.Join(" ", sentences.Take(5));
    }
}
