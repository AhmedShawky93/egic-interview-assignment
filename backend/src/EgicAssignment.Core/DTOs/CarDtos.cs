using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.DTOs;

public record ProductDto(
    int Id,
    int CarId,
    string Name,
    int Quantity,
    decimal UnitPrice,
    decimal Subtotal);

public record CarDto(
    int Id,
    string Name,
    string? PlateLetters,
    string? PlateNumbers,
    DateTime CreatedAtUtc,
    IReadOnlyList<ProductDto> Products,
    decimal TotalPrice);

public class CreateCarDto
{
    [Required(ErrorMessage = "Car name is required.")]
    [StringLength(150, MinimumLength = 2, ErrorMessage = "Car name must be between 2 and 150 characters.")]
    public string Name { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? PlateLetters { get; set; }

    [MaxLength(20)]
    public string? PlateNumbers { get; set; }
}

public class UpdateCarDto
{
    [Required(ErrorMessage = "Car name is required.")]
    [StringLength(150, MinimumLength = 2, ErrorMessage = "Car name must be between 2 and 150 characters.")]
    public string Name { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? PlateLetters { get; set; }

    [MaxLength(20)]
    public string? PlateNumbers { get; set; }
}

public class CreateProductDto
{
    [Required(ErrorMessage = "Product name is required.")]
    [StringLength(150, MinimumLength = 1, ErrorMessage = "Product name must be between 1 and 150 characters.")]
    public string Name { get; set; } = string.Empty;

    [Range(1, 1000000, ErrorMessage = "Quantity must be a positive integer (>= 1).")]
    public int Quantity { get; set; }

    [Range(0.01, 100000000, ErrorMessage = "Unit price must be a positive number (> 0).")]
    public decimal UnitPrice { get; set; }
}

public class UpdateProductDto
{
    [StringLength(150, MinimumLength = 1, ErrorMessage = "Product name must be between 1 and 150 characters.")]
    public string? Name { get; set; }

    [Range(1, 1000000, ErrorMessage = "Quantity must be a positive integer (>= 1).")]
    public int Quantity { get; set; }

    [Range(0.01, 100000000, ErrorMessage = "Unit price must be a positive number (> 0).")]
    public decimal UnitPrice { get; set; }
}
