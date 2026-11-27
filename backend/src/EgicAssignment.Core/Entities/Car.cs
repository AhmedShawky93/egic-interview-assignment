using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.Entities;

public class Car
{
    public int Id { get; set; }

    [Required]
    [MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? PlateLetters { get; set; }

    [MaxLength(20)]
    public string? PlateNumbers { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<Product> Products { get; set; } = new List<Product>();

    public decimal TotalPrice => Products.Sum(p => p.Subtotal);
}
