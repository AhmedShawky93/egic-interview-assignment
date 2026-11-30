using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.Entities;

public class SavedReport
{
    public int Id { get; set; }

    [Required]
    [MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string DataSource { get; set; } = string.Empty;

    [Required]
    public string DefinitionJson { get; set; } = string.Empty;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<ReportSchedule> Schedules { get; set; } = new List<ReportSchedule>();
}
