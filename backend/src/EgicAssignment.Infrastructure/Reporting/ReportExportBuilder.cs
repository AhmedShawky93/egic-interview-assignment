using System.Globalization;
using System.Text;
using ClosedXML.Excel;
using EgicAssignment.Core.Reporting;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace EgicAssignment.Infrastructure.Reporting;

public static class ReportExportBuilder
{
    static ReportExportBuilder()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public static (byte[] Content, string ContentType, string FileName) BuildExport(
        ReportExecutionResultDto report,
        string format)
    {
        var safeBaseName = SanitizeFileName(report.ReportName);
        var timestampSuffix = report.GeneratedAtUtc.ToString("yyyyMMdd_HHmm", CultureInfo.InvariantCulture);
        var normFormat = (format ?? "csv").Trim().ToLowerInvariant();

        return normFormat switch
        {
            "excel" or "xlsx" => (
                BuildExcel(report),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"{safeBaseName}_{timestampSuffix}.xlsx"),
            "pdf" => (
                BuildPdf(report),
                "application/pdf",
                $"{safeBaseName}_{timestampSuffix}.pdf"),
            _ => (
                BuildCsv(report),
                "text/csv; charset=utf-8",
                $"{safeBaseName}_{timestampSuffix}.csv")
        };
    }

    private static byte[] BuildCsv(ReportExecutionResultDto report)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"Report,{EscapeCsv(report.ReportName)}");
        sb.AppendLine($"Data Source,{EscapeCsv(report.DataSource)}");
        sb.AppendLine($"Generated At (UTC),{EscapeCsv(report.GeneratedAtUtc.ToString("yyyy-MM-dd HH:mm:ss 'UTC'", CultureInfo.InvariantCulture))}");
        sb.AppendLine($"Parameters Applied,{EscapeCsv(FormatParametersLine(report.AppliedParameters))}");
        sb.AppendLine($"Filters Applied,{EscapeCsv(FormatFiltersLine(report.AppliedFilters))}");
        if (!string.IsNullOrWhiteSpace(report.AiSummary))
        {
            sb.AppendLine($"AI Summary ({report.AiSummaryProvider ?? "AI-generated"}),{EscapeCsv(report.AiSummary)}");
        }
        sb.AppendLine();

        sb.AppendLine(string.Join(",", report.Columns.Select(c => EscapeCsv(c.Label))));

        foreach (var row in report.Rows)
        {
            var cells = report.Columns.Select(col =>
            {
                var raw = ReportDataProcessor.GetCellValue(row, col.Key);
                return EscapeCsv(FormatCellForDisplay(raw, col.Type));
            });
            sb.AppendLine(string.Join(",", cells));
        }

        if (report.Totals.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("Totals");
            foreach (var t in report.Totals)
            {
                sb.AppendLine($"{EscapeCsv($"{t.Function.ToUpperInvariant()} ({t.ColumnLabel})")},{EscapeCsv(t.Value?.ToString("0.##", CultureInfo.InvariantCulture) ?? "N/A")}");
                if (t.Groups is { Count: > 0 })
                {
                    foreach (var g in t.Groups)
                    {
                        sb.AppendLine($"{EscapeCsv($"  {t.GroupBy}: {g.GroupKey}")},{EscapeCsv(g.Value?.ToString("0.##", CultureInfo.InvariantCulture) ?? "N/A")}");
                    }
                }
            }
        }

        var preamble = Encoding.UTF8.GetPreamble();
        var body = Encoding.UTF8.GetBytes(sb.ToString());
        var combined = new byte[preamble.Length + body.Length];
        Buffer.BlockCopy(preamble, 0, combined, 0, preamble.Length);
        Buffer.BlockCopy(body, 0, combined, preamble.Length, body.Length);
        return combined;
    }

    private static byte[] BuildExcel(ReportExecutionResultDto report)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("Report");

        var currentRow = 1;
        ws.Cell(currentRow, 1).Value = report.ReportName;
        ws.Cell(currentRow, 1).Style.Font.Bold = true;
        ws.Cell(currentRow, 1).Style.Font.FontSize = 14;
        ws.Cell(currentRow, 1).Style.Font.FontColor = XLColor.FromHtml("#146C3B");
        currentRow++;

        ws.Cell(currentRow, 1).Value = "Generated At (UTC):";
        ws.Cell(currentRow, 1).Style.Font.Bold = true;
        ws.Cell(currentRow, 2).Value = report.GeneratedAtUtc.ToString("yyyy-MM-dd HH:mm:ss 'UTC'", CultureInfo.InvariantCulture);
        currentRow++;

        ws.Cell(currentRow, 1).Value = "Data Source:";
        ws.Cell(currentRow, 1).Style.Font.Bold = true;
        ws.Cell(currentRow, 2).Value = report.DataSource;
        currentRow++;

        ws.Cell(currentRow, 1).Value = "Parameters:";
        ws.Cell(currentRow, 1).Style.Font.Bold = true;
        ws.Cell(currentRow, 2).Value = FormatParametersLine(report.AppliedParameters);
        currentRow++;

        ws.Cell(currentRow, 1).Value = "Filters:";
        ws.Cell(currentRow, 1).Style.Font.Bold = true;
        ws.Cell(currentRow, 2).Value = FormatFiltersLine(report.AppliedFilters);
        currentRow++;

        if (!string.IsNullOrWhiteSpace(report.AiSummary))
        {
            ws.Cell(currentRow, 1).Value = report.AiSummaryProvider ?? "AI-generated Summary";
            ws.Cell(currentRow, 1).Style.Font.Bold = true;
            ws.Cell(currentRow, 2).Value = report.AiSummary;
            currentRow++;
        }

        currentRow++;

        for (var colIdx = 0; colIdx < report.Columns.Count; colIdx++)
        {
            var cell = ws.Cell(currentRow, colIdx + 1);
            cell.Value = report.Columns[colIdx].Label;
            cell.Style.Font.Bold = true;
            cell.Style.Font.FontColor = XLColor.White;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#146C3B");
        }
        currentRow++;

        foreach (var row in report.Rows)
        {
            for (var colIdx = 0; colIdx < report.Columns.Count; colIdx++)
            {
                var col = report.Columns[colIdx];
                var raw = ReportDataProcessor.GetCellValue(row, col.Key);
                var cell = ws.Cell(currentRow, colIdx + 1);

                if (col.Type is "number" or "currency" &&
                    ReportDataProcessor.TryConvertObjectToDecimal(raw, out var decVal))
                {
                    cell.Value = decVal;
                    cell.Style.NumberFormat.Format = col.Type == "currency" ? "#,##0.00" : "#,##0.##";
                }
                else
                {
                    cell.Value = FormatCellForDisplay(raw, col.Type);
                }
            }
            currentRow++;
        }

        if (report.Totals.Count > 0)
        {
            currentRow++;
            ws.Cell(currentRow, 1).Value = "Summary Totals";
            ws.Cell(currentRow, 1).Style.Font.Bold = true;
            currentRow++;

            foreach (var t in report.Totals)
            {
                ws.Cell(currentRow, 1).Value = $"{t.Function.ToUpperInvariant()} ({t.ColumnLabel})";
                ws.Cell(currentRow, 1).Style.Font.Bold = true;
                if (t.Value.HasValue)
                {
                    ws.Cell(currentRow, 2).Value = t.Value.Value;
                    ws.Cell(currentRow, 2).Style.NumberFormat.Format = "#,##0.00";
                    ws.Cell(currentRow, 2).Style.Font.Bold = true;
                }
                currentRow++;

                if (t.Groups is { Count: > 0 })
                {
                    foreach (var g in t.Groups)
                    {
                        ws.Cell(currentRow, 1).Value = $"  {t.GroupBy}: {g.GroupKey} ({g.Count})";
                        if (g.Value.HasValue)
                        {
                            ws.Cell(currentRow, 2).Value = g.Value.Value;
                            ws.Cell(currentRow, 2).Style.NumberFormat.Format = "#,##0.00";
                        }
                        currentRow++;
                    }
                }
            }
        }

        ws.Columns().AdjustToContents(1, 60);

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    private static byte[] BuildPdf(ReportExecutionResultDto report)
    {
        var isLandscape = report.Columns.Count > 5;

        var doc = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(isLandscape ? PageSizes.A4.Landscape() : PageSizes.A4);
                page.Margin(28);
                page.DefaultTextStyle(x => x.FontFamily("Arial").FontSize(9.5f).FontColor(Colors.Grey.Darken4));

                page.Header().Column(col =>
                {
                    col.Item().Row(row =>
                    {
                        row.RelativeItem().Column(inner =>
                        {
                            inner.Item().Text(report.ReportName).FontSize(16).Bold().FontColor("#146C3B");
                            inner.Item().Text($"Data Source: {report.DataSource}  |  Generated: {report.GeneratedAtUtc:yyyy-MM-dd HH:mm:ss} UTC")
                                .FontSize(8.5f).FontColor(Colors.Grey.Darken2);
                        });
                        row.ConstantItem(90).AlignRight().Text($"Rows: {report.FilteredRowCount}")
                            .FontSize(9).SemiBold().FontColor("#146C3B");
                    });

                    col.Item().PaddingTop(4).Background(Colors.Grey.Lighten4).Padding(6).Column(meta =>
                    {
                        meta.Item().Text($"Parameters: {FormatParametersLine(report.AppliedParameters)}").FontSize(8);
                        meta.Item().Text($"Filters: {FormatFiltersLine(report.AppliedFilters)}").FontSize(8);
                    });

                    if (!string.IsNullOrWhiteSpace(report.AiSummary))
                    {
                        col.Item().PaddingTop(6).Border(1).BorderColor("#146C3B").Background("#F1F8F4").Padding(7).Column(ai =>
                        {
                            ai.Item().Text(report.AiSummaryProvider ?? "AI-generated Summary")
                                .FontSize(8).Bold().FontColor("#146C3B");
                            ai.Item().PaddingTop(2).Text(report.AiSummary).FontSize(8.5f);
                        });
                    }

                    col.Item().PaddingTop(8);
                });

                page.Content().Column(content =>
                {
                    content.Item().Table(table =>
                    {
                        table.ColumnsDefinition(cols =>
                        {
                            foreach (var _ in report.Columns)
                            {
                                cols.RelativeColumn();
                            }
                        });

                        table.Header(header =>
                        {
                            foreach (var colDef in report.Columns)
                            {
                                header.Cell()
                                    .Background("#146C3B")
                                    .PaddingVertical(5)
                                    .PaddingHorizontal(6)
                                    .Text(colDef.Label)
                                    .FontColor(Colors.White)
                                    .FontSize(8.5f)
                                    .Bold();
                            }
                        });

                        var rowIdx = 0;
                        foreach (var row in report.Rows)
                        {
                            var bg = rowIdx % 2 == 0 ? Colors.White : Colors.Grey.Lighten5;
                            foreach (var colDef in report.Columns)
                            {
                                var raw = ReportDataProcessor.GetCellValue(row, colDef.Key);
                                table.Cell()
                                    .Background(bg)
                                    .BorderBottom(0.5f)
                                    .BorderColor(Colors.Grey.Lighten3)
                                    .PaddingVertical(4)
                                    .PaddingHorizontal(6)
                                    .Text(FormatCellForDisplay(raw, colDef.Type))
                                    .FontSize(8.5f);
                            }
                            rowIdx++;
                        }
                    });

                    if (report.Totals.Count > 0)
                    {
                        content.Item().PaddingTop(12).Background(Colors.Grey.Lighten4).Padding(8).Column(totCol =>
                        {
                            totCol.Item().Text("Calculated Totals (Filtered Rows)").Bold().FontSize(9.5f).FontColor("#146C3B");
                            foreach (var t in report.Totals)
                            {
                                totCol.Item().PaddingTop(2).Text(
                                    $"{t.Function.ToUpperInvariant()} of {t.ColumnLabel}: {t.Value?.ToString("N2", CultureInfo.InvariantCulture) ?? "N/A"}")
                                    .SemiBold().FontSize(9);

                                if (t.Groups is { Count: > 0 })
                                {
                                    var groupLine = string.Join("  |  ", t.Groups.Select(g =>
                                        $"{g.GroupKey}: {g.Value?.ToString("N2", CultureInfo.InvariantCulture)} ({g.Count})"));
                                    totCol.Item().Text($"By {t.GroupBy}: {groupLine}").FontSize(8).FontColor(Colors.Grey.Darken2);
                                }
                            }
                        });
                    }
                });

                page.Footer().AlignCenter().Text(x =>
                {
                    x.Span("Page ").FontSize(8);
                    x.CurrentPageNumber().FontSize(8);
                    x.Span(" of ").FontSize(8);
                    x.TotalPages().FontSize(8);
                });
            });
        });

        return doc.GeneratePdf();
    }

    private static string FormatCellForDisplay(object? raw, string type)
    {
        if (raw is null)
        {
            return string.Empty;
        }

        if (type == "currency" && ReportDataProcessor.TryConvertObjectToDecimal(raw, out var curr))
        {
            return curr.ToString("N2", CultureInfo.InvariantCulture);
        }

        if (type == "number" && ReportDataProcessor.TryConvertObjectToDecimal(raw, out var num))
        {
            return num % 1 == 0
                ? num.ToString("N0", CultureInfo.InvariantCulture)
                : num.ToString("N2", CultureInfo.InvariantCulture);
        }

        if (type == "date" && ReportDataProcessor.TryConvertObjectToDate(raw, out var dt))
        {
            return dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        }

        return ReportDataProcessor.FormatCellText(raw);
    }

    private static string FormatParametersLine(Dictionary<string, string> applied) =>
        applied.Count == 0
            ? "None"
            : string.Join(", ", applied.Select(kvp => $"{kvp.Key} = {kvp.Value}"));

    private static string FormatFiltersLine(IReadOnlyList<string> filters) =>
        filters.Count == 0
            ? "None"
            : string.Join("; ", filters);

    private static string EscapeCsv(string? value)
    {
        var s = value ?? string.Empty;
        if (s.Contains(',') || s.Contains('"') || s.Contains('\n') || s.Contains('\r'))
        {
            return $"\"{s.Replace("\"", "\"\"")}\"";
        }
        return s;
    }

    private static string SanitizeFileName(string raw)
    {
        var invalid = Path.GetInvalidFileNameChars().ToHashSet();
        var sb = new StringBuilder(raw.Length);
        foreach (var ch in raw.Trim())
        {
            sb.Append(invalid.Contains(ch) || char.IsWhiteSpace(ch) ? '_' : ch);
        }
        var clean = sb.ToString().Trim('_');
        return string.IsNullOrEmpty(clean) ? "report" : clean;
    }
}
