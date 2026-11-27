using EgicAssignment.Core.DTOs;
using EgicAssignment.Core.Interfaces;
using EgicAssignment.Core.Locations;
using Microsoft.AspNetCore.Mvc;

namespace EgicAssignment.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class LocationsController(
    ILocationService locationService,
    IHttpClientFactory httpClientFactory) : ControllerBase
{
    private static readonly HashSet<string> AllowedMapHosts = new(StringComparer.OrdinalIgnoreCase)
    {
        "maps.app.goo.gl",
        "goo.gl",
        "google.com",
        "www.google.com",
        "maps.google.com",
        "openstreetmap.org",
        "www.openstreetmap.org",
        "maps.apple.com",
        "waze.com",
        "www.waze.com",
        "bing.com",
        "www.bing.com"
    };

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<TraderLocationDto>>> GetLocations(
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var locations = await locationService.GetLocationsAsync(search, cancellationToken);
        return Ok(locations);
    }

    [HttpPost]
    public async Task<ActionResult<TraderLocationDto>> CreateLocation(
        [FromBody] CreateTraderLocationDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var created = await locationService.CreateLocationAsync(dto, cancellationToken);
            return Ok(created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteLocation(int id, CancellationToken cancellationToken)
    {
        var deleted = await locationService.DeleteLocationAsync(id, cancellationToken);
        return deleted ? NoContent() : NotFound();
    }

    [HttpPost("resolve-url")]
    public async Task<ActionResult<ResolvedCoordinatesDto>> ResolveUrl(
        [FromBody] ResolveMapUrlRequestDto dto,
        CancellationToken cancellationToken)
    {
        var input = dto.Url?.Trim() ?? string.Empty;
        if (MapCoordinateExtractor.TryExtractCoordinates(input, out var directLat, out var directLng))
        {
            return Ok(new ResolvedCoordinatesDto(directLat, directLng, input));
        }

        if (!Uri.TryCreate(input, UriKind.Absolute, out var uri) ||
            !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) ||
            !AllowedMapHosts.Contains(uri.Host))
        {
            return BadRequest(new
            {
                message = "Could not extract coordinates. Paste a valid Google Maps / OpenStreetMap link or 'latitude, longitude'."
            });
        }

        try
        {
            var client = httpClientFactory.CreateClient("MapUrlResolver");
            using var response = await client.GetAsync(uri, cancellationToken);
            var finalUrl = response.RequestMessage?.RequestUri?.ToString() ?? input;

            if (MapCoordinateExtractor.TryExtractCoordinates(finalUrl, out var redirLat, out var redirLng))
            {
                return Ok(new ResolvedCoordinatesDto(redirLat, redirLng, finalUrl));
            }

            var html = await response.Content.ReadAsStringAsync(cancellationToken);
            if (MapCoordinateExtractor.TryExtractCoordinates(html, out var bodyLat, out var bodyLng))
            {
                return Ok(new ResolvedCoordinatesDto(bodyLat, bodyLng, finalUrl));
            }

            return BadRequest(new
            {
                message = "Followed the map link, but could not find exact coordinates inside it."
            });
        }
        catch
        {
            return BadRequest(new
            {
                message = "Unable to resolve shortened map link right now. You can paste full coordinates directly."
            });
        }
    }
}
