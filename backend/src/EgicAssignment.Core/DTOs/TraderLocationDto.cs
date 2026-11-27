using System.ComponentModel.DataAnnotations;

namespace EgicAssignment.Core.DTOs;

public record TraderLocationDto(
    int Id,
    int SalCode,
    string ShopName,
    double Latitude,
    double Longitude);

public class CreateTraderLocationDto
{
    [Required(ErrorMessage = "Location name is required.")]
    [StringLength(200, MinimumLength = 2, ErrorMessage = "Location name must be between 2 and 200 characters.")]
    public string ShopName { get; set; } = string.Empty;

    public int? SalCode { get; set; }

    [Range(-90, 90, ErrorMessage = "Latitude must be between -90 and 90.")]
    public double Latitude { get; set; }

    [Range(-180, 180, ErrorMessage = "Longitude must be between -180 and 180.")]
    public double Longitude { get; set; }
}

public class ResolveMapUrlRequestDto
{
    [Required]
    public string Url { get; set; } = string.Empty;
}

public record ResolvedCoordinatesDto(
    double Latitude,
    double Longitude,
    string? ResolvedUrl);
