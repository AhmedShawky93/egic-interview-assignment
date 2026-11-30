using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.Entities;

public class ReportSchedule
{
    public int Id { get; set; }

    public int? SavedReportId { get; set; }

    public SavedReport? SavedReport { get; set; }

    [Required]
    [MaxLength(200)]
    public string ReportName { get; set; } = string.Empty;

    [Required]
    public string DefinitionJson { get; set; } = string.Empty;

    [Required]
    public string ParameterValuesJson { get; set; } = "{}";

    [Required]
    public string FiltersJson { get; set; } = "[]";

    public string? SortJson { get; set; }

    [Required]
    [MaxLength(20)]
    public string OutputFormat { get; set; } = "pdf";

    public bool IncludeAiSummary { get; set; }

    [Required]
    [MaxLength(1000)]
    public string Recipients { get; set; } = string.Empty;

    [Required]
    [MaxLength(300)]
    public string Subject { get; set; } = string.Empty;

    [Required]
    [MaxLength(40)]
    public string RunAtLocal { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string TimeZone { get; set; } = "Africa/Cairo";

    [Required]
    [MaxLength(20)]
    public string Repeat { get; set; } = "once";

    public bool IsPaused { get; set; }

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "pending";

    [MaxLength(2000)]
    public string? LastError { get; set; }

    public DateTime? LastRunAtUtc { get; set; }

    public DateTime? NextRunAtUtc { get; set; }

    [MaxLength(150)]
    public string? HangfireJobId { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<ReportScheduleRun> Runs { get; set; } = new List<ReportScheduleRun>();
}
