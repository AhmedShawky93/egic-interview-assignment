using EgicAssignment.Core.DTOs;
using EgicAssignment.Core.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace EgicAssignment.Api.Controllers;

[ApiController]
[Route("api/catalog-items")]
public class CatalogItemsController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CatalogItemDto>>> GetAll(CancellationToken cancellationToken)
    {
        var items = await catalogService.GetAllAsync(cancellationToken);
        return Ok(items);
    }

    [HttpPost]
    public async Task<ActionResult<CatalogItemDto>> Create(
        [FromBody] CreateCatalogItemDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var created = await catalogService.CreateAsync(dto, cancellationToken);
            return Ok(created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        var deleted = await catalogService.DeleteAsync(id, cancellationToken);
        return deleted ? NoContent() : NotFound();
    }
}
