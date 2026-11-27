using System.Text.RegularExpressions;
using EgicAssignment.Core.DTOs;
using EgicAssignment.Core.Entities;
using EgicAssignment.Core.Interfaces;
using EgicAssignment.Core.NationalId;
using EgicAssignment.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace EgicAssignment.Infrastructure.Services;

public class CarService(AppDbContext context) : ICarService
{
    public async Task<IReadOnlyList<CarDto>> GetAllCarsAsync(CancellationToken cancellationToken = default)
    {
        var cars = await context.Cars
            .AsNoTracking()
            .Include(c => c.Products.OrderBy(p => p.Id))
            .OrderBy(c => c.Id)
            .ToListAsync(cancellationToken);

        return cars.Select(MapCar).ToList();
    }

    public async Task<CarDto?> GetCarByIdAsync(int id, CancellationToken cancellationToken = default)
    {
        var car = await context.Cars
            .AsNoTracking()
            .Include(c => c.Products.OrderBy(p => p.Id))
            .FirstOrDefaultAsync(c => c.Id == id, cancellationToken);

        return car is null ? null : MapCar(car);
    }

    public async Task<CarDto> CreateCarAsync(CreateCarDto dto, CancellationToken cancellationToken = default)
    {
        var trimmedName = dto.Name.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            throw new ArgumentException("Car name is required.", nameof(dto));
        }

        var (plateLetters, plateNumbers) = NormalizePlate(dto.PlateLetters, dto.PlateNumbers);
        await EnsureUniquePlateAsync(plateLetters, plateNumbers, excludeCarId: null, cancellationToken);

        var car = new Car
        {
            Name = trimmedName,
            PlateLetters = plateLetters,
            PlateNumbers = plateNumbers
        };

        context.Cars.Add(car);
        await context.SaveChangesAsync(cancellationToken);

        return MapCar(car);
    }

    public async Task<CarDto?> UpdateCarAsync(int id, UpdateCarDto dto, CancellationToken cancellationToken = default)
    {
        var car = await context.Cars
            .Include(c => c.Products.OrderBy(p => p.Id))
            .FirstOrDefaultAsync(c => c.Id == id, cancellationToken);

        if (car is null)
        {
            return null;
        }

        var trimmedName = dto.Name.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            throw new ArgumentException("Car name is required.", nameof(dto));
        }

        var (plateLetters, plateNumbers) = NormalizePlate(dto.PlateLetters, dto.PlateNumbers);
        await EnsureUniquePlateAsync(plateLetters, plateNumbers, excludeCarId: id, cancellationToken);

        car.Name = trimmedName;
        car.PlateLetters = plateLetters;
        car.PlateNumbers = plateNumbers;

        await context.SaveChangesAsync(cancellationToken);
        return MapCar(car);
    }

    public async Task<bool> DeleteCarAsync(int id, CancellationToken cancellationToken = default)
    {
        var car = await context.Cars.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (car is null)
        {
            return false;
        }

        context.Cars.Remove(car);
        await context.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<ProductDto?> AddProductAsync(int carId, CreateProductDto dto, CancellationToken cancellationToken = default)
    {
        ValidateProductValues(dto.Name, dto.Quantity, dto.UnitPrice);

        var carExists = await context.Cars.AnyAsync(c => c.Id == carId, cancellationToken);
        if (!carExists)
        {
            return null;
        }

        var product = new Product
        {
            CarId = carId,
            Name = dto.Name.Trim(),
            Quantity = dto.Quantity,
            UnitPrice = decimal.Round(dto.UnitPrice, 2, MidpointRounding.AwayFromZero)
        };

        context.Products.Add(product);
        await context.SaveChangesAsync(cancellationToken);

        return MapProduct(product);
    }

    public async Task<ProductDto?> UpdateProductAsync(
        int carId,
        int productId,
        UpdateProductDto dto,
        CancellationToken cancellationToken = default)
    {
        var product = await context.Products
            .FirstOrDefaultAsync(p => p.Id == productId && p.CarId == carId, cancellationToken);

        if (product is null)
        {
            return null;
        }

        var targetName = string.IsNullOrWhiteSpace(dto.Name) ? product.Name : dto.Name.Trim();
        ValidateProductValues(targetName, dto.Quantity, dto.UnitPrice);

        product.Name = targetName;
        product.Quantity = dto.Quantity;
        product.UnitPrice = decimal.Round(dto.UnitPrice, 2, MidpointRounding.AwayFromZero);

        await context.SaveChangesAsync(cancellationToken);
        return MapProduct(product);
    }

    public async Task<bool> DeleteProductAsync(int carId, int productId, CancellationToken cancellationToken = default)
    {
        var product = await context.Products
            .FirstOrDefaultAsync(p => p.Id == productId && p.CarId == carId, cancellationToken);

        if (product is null)
        {
            return false;
        }

        context.Products.Remove(product);
        await context.SaveChangesAsync(cancellationToken);
        return true;
    }

    private static (string? Letters, string? Numbers) NormalizePlate(string? rawLetters, string? rawNumbers)
    {
        var compactLetters = Regex.Replace(rawLetters ?? string.Empty, @"\s+", string.Empty);
        var normalizedDigits = EgyptianNationalIdParser.NormalizeDigits(rawNumbers);
        var compactNumbers = Regex.Replace(normalizedDigits, @"\s+", string.Empty);

        if (string.IsNullOrEmpty(compactLetters) && string.IsNullOrEmpty(compactNumbers))
        {
            return (null, null);
        }

        if (string.IsNullOrEmpty(compactLetters) || string.IsNullOrEmpty(compactNumbers))
        {
            throw new ArgumentException("License plate must include both letters and digits.");
        }

        if (!compactLetters.All(char.IsLetter))
        {
            throw new ArgumentException("License plate letters must contain letters only.");
        }

        if (compactLetters.Length > 10)
        {
            throw new ArgumentException("License plate letters cannot exceed 10 characters.");
        }

        if (!compactNumbers.All(char.IsAsciiDigit) || compactNumbers.Length > 10)
        {
            throw new ArgumentException("License plate numbers must contain 1 to 10 digits only.");
        }

        var spacedLetters = string.Join(' ', compactLetters.ToCharArray());
        return (spacedLetters, compactNumbers);
    }

    private async Task EnsureUniquePlateAsync(
        string? plateLetters,
        string? plateNumbers,
        int? excludeCarId,
        CancellationToken cancellationToken)
    {
        if (plateLetters is null || plateNumbers is null)
        {
            return;
        }

        var targetLettersKey = plateLetters.Replace(" ", string.Empty);
        var existingPlates = await context.Cars
            .AsNoTracking()
            .Where(c => c.Id != excludeCarId && c.PlateLetters != null && c.PlateNumbers != null)
            .Select(c => new { c.PlateLetters, c.PlateNumbers })
            .ToListAsync(cancellationToken);

        var duplicateExists = existingPlates.Any(p =>
            string.Equals(p.PlateLetters!.Replace(" ", string.Empty), targetLettersKey, StringComparison.OrdinalIgnoreCase) &&
            string.Equals(p.PlateNumbers, plateNumbers, StringComparison.Ordinal));

        if (duplicateExists)
        {
            throw new ArgumentException("رقم اللوحة مسجل بالفعل لسيارة أخرى. / License plate is already registered to another car.");
        }
    }

    private static void ValidateProductValues(string name, int quantity, decimal unitPrice)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new ArgumentException("Product name is required.");
        }

        if (quantity <= 0)
        {
            throw new ArgumentException("Quantity must be a positive integer greater than zero.");
        }

        if (unitPrice <= 0)
        {
            throw new ArgumentException("Unit price must be a positive number greater than zero.");
        }
    }

    private static CarDto MapCar(Car car)
    {
        var products = car.Products.Select(MapProduct).ToList();
        var total = products.Sum(p => p.Subtotal);
        return new CarDto(car.Id, car.Name, car.PlateLetters, car.PlateNumbers, car.CreatedAtUtc, products, total);
    }

    private static ProductDto MapProduct(Product product) =>
        new(
            product.Id,
            product.CarId,
            product.Name,
            product.Quantity,
            product.UnitPrice,
            decimal.Round(product.Quantity * product.UnitPrice, 2, MidpointRounding.AwayFromZero));
}
