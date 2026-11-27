using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.Entities;

public class TraderLocation
{
    public int Id { get; set; }

    public int SalCode { get; set; }

    [Required]
    [MaxLength(200)]
    public string ShopName { get; set; } = string.Empty;

    public double Latitude { get; set; }

    public double Longitude { get; set; }
}
