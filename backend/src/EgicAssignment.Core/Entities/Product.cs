using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.Entities;

public class Product
{
    public int Id { get; set; }

    public int CarId { get; set; }

    public Car? Car { get; set; }

    [Required]
    [MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [Range(1, int.MaxValue, ErrorMessage = "Quantity must be a positive whole number.")]
    public int Quantity { get; set; }

    [Range(0.01, double.MaxValue, ErrorMessage = "Unit price must be greater than zero.")]
    public decimal UnitPrice { get; set; }

    public decimal Subtotal => Quantity * UnitPrice;
}
