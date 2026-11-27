using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.DTOs;

public record CatalogItemDto(
    int Id,
    string NameAr,
    string NameEn,
    int DefaultQuantity,
    decimal UnitPrice);

public class CreateCatalogItemDto
{
    [Required(ErrorMessage = "Arabic product name is required.")]
    [StringLength(150, MinimumLength = 1, ErrorMessage = "Arabic name must be between 1 and 150 characters.")]
    public string NameAr { get; set; } = string.Empty;

    [Required(ErrorMessage = "English product name is required.")]
    [StringLength(150, MinimumLength = 1, ErrorMessage = "English name must be between 1 and 150 characters.")]
    public string NameEn { get; set; } = string.Empty;

    [Range(1, 1000000, ErrorMessage = "Default quantity must be a positive integer (>= 1).")]
    public int DefaultQuantity { get; set; } = 1;

    [Range(0.01, 100000000, ErrorMessage = "Unit price must be a positive number (> 0).")]
    public decimal UnitPrice { get; set; }
}
