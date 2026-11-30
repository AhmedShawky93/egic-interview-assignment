using System.Text.Json;

namespace EgicAssignment.Core.Reporting;

public class ReportDefinition
{
    public string Name { get; set; } = string.Empty;
    public string DataSource { get; set; } = string.Empty;
    public string Query { get; set; } = string.Empty;
    public List<ReportParameterDefinition>? Parameters { get; set; }
    public List<ReportColumnDefinition> Columns { get; set; } = [];
    public List<ReportFilterSpec>? Filters { get; set; }
    public List<ReportSortSpec>? Sort { get; set; }
    public List<ReportTotalSpec>? Totals { get; set; }
    public ReportOutputSpec? Output { get; set; }
    public ReportScheduleSpec? Schedule { get; set; }
    public ReportChartSpec? Chart { get; set; }
}

public class ReportParameterDefinition
{
    public string Name { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Type { get; set; } = "text";
    public string? OptionsQuery { get; set; }
    public List<ParameterOptionItem>? Options { get; set; }
    public JsonElement? Default { get; set; }
    public bool Required { get; set; }
}

public record ParameterOptionItem(string Value, string Label);

public class ReportColumnDefinition
{
    public string Key { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Type { get; set; } = "text";
}

public class ReportFilterSpec
{
    public string Column { get; set; } = string.Empty;
    public string Operator { get; set; } = "contains";
    public JsonElement? Value { get; set; }
    public JsonElement? ValueTo { get; set; }
}

public class ReportSortSpec
{
    public string Column { get; set; } = string.Empty;
    public string Direction { get; set; } = "asc";
}

public class ReportTotalSpec
{
    public string Column { get; set; } = string.Empty;
    public string Function { get; set; } = "sum";
    public string? GroupBy { get; set; }
}

public class ReportOutputSpec
{
    public string Format { get; set; } = "screen";
    public bool AiSummary { get; set; }
}

public class ReportScheduleSpec
{
    public List<string> Recipients { get; set; } = [];
    public string Subject { get; set; } = string.Empty;
    public string RunAt { get; set; } = string.Empty;
    public string TimeZone { get; set; } = "Africa/Cairo";
    public string Repeat { get; set; } = "once";
}

public class ReportChartSpec
{
    public string LabelColumn { get; set; } = string.Empty;
    public string ValueColumn { get; set; } = string.Empty;
    public string Function { get; set; } = "sum";
}

public record DataSourceColumnSchema(string Name, string DataType);

public record DataSourceTableSchema(string TableName, IReadOnlyList<DataSourceColumnSchema> Columns);

public record DataSourceSchemaDto(
    string Name,
    string Type,
    string Description,
    IReadOnlyList<DataSourceTableSchema> Tables);

public record PromptTemplateDto(
    string DataSource,
    DataSourceSchemaDto Schema,
    string PromptTemplate);

public record ValidationFieldError(string Field, string Message);

public record ValidateReportResponseDto(
    bool IsValid,
    ReportDefinition? NormalizedDefinition,
    string? NormalizedJson,
    IReadOnlyList<ValidationFieldError> Errors,
    string? AiCorrectionPrompt,
    Dictionary<string, IReadOnlyList<ParameterOptionItem>>? ParameterOptions);

public class ValidateReportRequestDto
{
    public string RawDefinition { get; set; } = string.Empty;
}

public class ExecuteReportRequestDto
{
    public string RawDefinition { get; set; } = string.Empty;
    public Dictionary<string, JsonElement>? ParameterValues { get; set; }
    public List<ReportFilterSpec>? Filters { get; set; }
    public List<ReportSortSpec>? Sort { get; set; }
    public string? GroupBy { get; set; }
    public bool? IncludeAiSummary { get; set; }
}

public record CalculatedTotalResult(
    string Column,
    string ColumnLabel,
    string Function,
    decimal? Value,
    string? GroupBy,
    IReadOnlyList<GroupedTotalItem>? Groups);

public record GroupedTotalItem(string GroupKey, decimal? Value, int Count);

public record ReportExecutionResultDto(
    string ReportName,
    string DataSource,
    DateTime GeneratedAtUtc,
    IReadOnlyList<ReportColumnDefinition> Columns,
    IReadOnlyList<Dictionary<string, object?>> Rows,
    int TotalQueryRows,
    int FilteredRowCount,
    bool RowLimitReached,
    Dictionary<string, string> AppliedParameters,
    IReadOnlyList<string> AppliedFilters,
    IReadOnlyList<CalculatedTotalResult> Totals,
    string? AiSummary,
    string? AiSummaryProvider);

public class ExportReportRequestDto : ExecuteReportRequestDto
{
    public string Format { get; set; } = "csv";
}

public record SavedReportDto(
    int Id,
    string Name,
    string DataSource,
    string DefinitionJson,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public class SaveReportRequestDto
{
    public string? Name { get; set; }
    public string RawDefinition { get; set; } = string.Empty;
}

public class RenameSavedReportDto
{
    public string Name { get; set; } = string.Empty;
}

public record ReportScheduleRunDto(
    int Id,
    int ReportScheduleId,
    string TriggerType,
    DateTime StartedAtUtc,
    DateTime CompletedAtUtc,
    string Status,
    string Recipients,
    string OutputFormat,
    string? AttachmentFileName,
    int RowCount,
    string? ErrorMessage);

public record ReportScheduleDto(
    int Id,
    int? SavedReportId,
    string ReportName,
    string DefinitionJson,
    string ParameterValuesJson,
    string FiltersJson,
    string? SortJson,
    string OutputFormat,
    bool IncludeAiSummary,
    IReadOnlyList<string> Recipients,
    string Subject,
    string RunAtLocal,
    string TimeZone,
    string Repeat,
    bool IsPaused,
    string Status,
    string? LastError,
    DateTime? LastRunAtUtc,
    DateTime? NextRunAtUtc,
    DateTime CreatedAtUtc,
    IReadOnlyList<ReportScheduleRunDto> RecentRuns);

public class UpsertReportScheduleDto
{
    public int? SavedReportId { get; set; }
    public string? ReportName { get; set; }
    public string RawDefinition { get; set; } = string.Empty;
    public Dictionary<string, JsonElement>? ParameterValues { get; set; }
    public List<ReportFilterSpec>? Filters { get; set; }
    public List<ReportSortSpec>? Sort { get; set; }
    public string OutputFormat { get; set; } = "pdf";
    public bool IncludeAiSummary { get; set; }
    public List<string> Recipients { get; set; } = [];
    public string Subject { get; set; } = string.Empty;
    public string RunAt { get; set; } = string.Empty;
    public string TimeZone { get; set; } = "Africa/Cairo";
    public string Repeat { get; set; } = "once";
}
