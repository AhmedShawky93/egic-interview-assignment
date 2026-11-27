using EgicAssignment.Core.DTOs;
using EgicAssignment.Core.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace EgicAssignment.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class CarsController(ICarService carService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CarDto>>> GetCars(CancellationToken cancellationToken)
    {
        var cars = await carService.GetAllCarsAsync(cancellationToken);
        return Ok(cars);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<CarDto>> GetCar(int id, CancellationToken cancellationToken)
    {
        var car = await carService.GetCarByIdAsync(id, cancellationToken);
        return car is null ? NotFound() : Ok(car);
    }

    [HttpPost]
    public async Task<ActionResult<CarDto>> CreateCar([FromBody] CreateCarDto dto, CancellationToken cancellationToken)
    {
        try
        {
            var created = await carService.CreateCarAsync(dto, cancellationToken);
            return CreatedAtAction(nameof(GetCar), new { id = created.Id }, created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<CarDto>> UpdateCar(
        int id,
        [FromBody] UpdateCarDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var updated = await carService.UpdateCarAsync(id, dto, cancellationToken);
            return updated is null ? NotFound(new { message = $"Car {id} was not found." }) : Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteCar(int id, CancellationToken cancellationToken)
    {
        var deleted = await carService.DeleteCarAsync(id, cancellationToken);
        return deleted ? NoContent() : NotFound();
    }

    [HttpPost("{carId:int}/products")]
    public async Task<ActionResult<ProductDto>> AddProduct(
        int carId,
        [FromBody] CreateProductDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var product = await carService.AddProductAsync(carId, dto, cancellationToken);
            return product is null ? NotFound(new { message = $"Car {carId} was not found." }) : Ok(product);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPut("{carId:int}/products/{productId:int}")]
    public async Task<ActionResult<ProductDto>> UpdateProduct(
        int carId,
        int productId,
        [FromBody] UpdateProductDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var product = await carService.UpdateProductAsync(carId, productId, dto, cancellationToken);
            return product is null
                ? NotFound(new { message = $"Product {productId} on Car {carId} was not found." })
                : Ok(product);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("{carId:int}/products/{productId:int}")]
    public async Task<IActionResult> DeleteProduct(int carId, int productId, CancellationToken cancellationToken)
    {
        var deleted = await carService.DeleteProductAsync(carId, productId, cancellationToken);
        return deleted ? NoContent() : NotFound();
    }
}
