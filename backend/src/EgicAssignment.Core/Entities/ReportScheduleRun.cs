using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.Entities;

public class ReportScheduleRun
{
    public int Id { get; set; }

    public int ReportScheduleId { get; set; }

    public ReportSchedule? ReportSchedule { get; set; }

    [Required]
    [MaxLength(30)]
    public string TriggerType { get; set; } = "scheduled";

    public DateTime StartedAtUtc { get; set; } = DateTime.UtcNow;

    public DateTime CompletedAtUtc { get; set; } = DateTime.UtcNow;

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "sent";

    [Required]
    [MaxLength(1000)]
    public string Recipients { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string OutputFormat { get; set; } = "pdf";

    [MaxLength(260)]
    public string? AttachmentFileName { get; set; }

    public int RowCount { get; set; }

    [MaxLength(2000)]
    public string? ErrorMessage { get; set; }
}
