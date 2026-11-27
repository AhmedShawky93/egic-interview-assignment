using EgicAssignment.Core.DTOs;

namespace EgicAssignment.Core.Interfaces;

public interface ICarService
{
    Task<IReadOnlyList<CarDto>> GetAllCarsAsync(CancellationToken cancellationToken = default);
    Task<CarDto?> GetCarByIdAsync(int id, CancellationToken cancellationToken = default);
    Task<CarDto> CreateCarAsync(CreateCarDto dto, CancellationToken cancellationToken = default);
    Task<CarDto?> UpdateCarAsync(int id, UpdateCarDto dto, CancellationToken cancellationToken = default);
    Task<bool> DeleteCarAsync(int id, CancellationToken cancellationToken = default);
    Task<ProductDto?> AddProductAsync(int carId, CreateProductDto dto, CancellationToken cancellationToken = default);
    Task<ProductDto?> UpdateProductAsync(int carId, int productId, UpdateProductDto dto, CancellationToken cancellationToken = default);
    Task<bool> DeleteProductAsync(int carId, int productId, CancellationToken cancellationToken = default);
}

public interface ICatalogService
{
    Task<IReadOnlyList<CatalogItemDto>> GetAllAsync(CancellationToken cancellationToken = default);
    Task<CatalogItemDto> CreateAsync(CreateCatalogItemDto dto, CancellationToken cancellationToken = default);
    Task<bool> DeleteAsync(int id, CancellationToken cancellationToken = default);
}

public interface ILocationService
{
    Task<IReadOnlyList<TraderLocationDto>> GetLocationsAsync(string? search, CancellationToken cancellationToken = default);
    Task<TraderLocationDto> CreateLocationAsync(CreateTraderLocationDto dto, CancellationToken cancellationToken = default);
    Task<bool> DeleteLocationAsync(int id, CancellationToken cancellationToken = default);
}
