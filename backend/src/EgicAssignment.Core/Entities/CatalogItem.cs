using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.Entities;

public class CatalogItem
{
    public int Id { get; set; }

    [Required]
    [MaxLength(150)]
    public string NameAr { get; set; } = string.Empty;

    [Required]
    [MaxLength(150)]
    public string NameEn { get; set; } = string.Empty;

    [Range(1, 1000000, ErrorMessage = "Default quantity must be a positive whole number.")]
    public int DefaultQuantity { get; set; } = 1;

    [Range(0.01, 100000000, ErrorMessage = "Unit price must be greater than zero.")]
    public decimal UnitPrice { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
