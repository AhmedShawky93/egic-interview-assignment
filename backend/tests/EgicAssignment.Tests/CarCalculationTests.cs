using System.ComponentModel.DataAnnotations;
using EgicAssignment.Core.DTOs;
using EgicAssignment.Core.Entities;

namespace EgicAssignment.Tests;

public class CarCalculationTests
{
    [Fact]
    public void ProductSubtotal_ComputesQuantityTimesUnitPrice()
    {
        var product = new Product
        {
            Id = 1,
            CarId = 1,
            Name = "Brake Pads",
            Quantity = 3,
            UnitPrice = 450.50m
        };

        Assert.Equal(1351.50m, product.Subtotal);
    }

    [Fact]
    public void CarTotalPrice_SumsAllProductSubtotals()
    {
        var car = new Car
        {
            Id = 1,
            Name = "Toyota Corolla 2024",
            Products =
            [
                new Product { Name = "Oil", Quantity = 2, UnitPrice = 900m },
                new Product { Name = "Filter", Quantity = 3, UnitPrice = 150.25m }
            ]
        };

        Assert.Equal(2250.75m, car.TotalPrice);
    }

    [Fact]
    public void CarTotalPrice_WhenNoProducts_ReturnsZero()
    {
        var car = new Car { Id = 2, Name = "Empty Car" };
        Assert.Equal(0m, car.TotalPrice);
    }

    [Theory]
    [InlineData(0, 100)]
    [InlineData(-2, 100)]
    [InlineData(1, 0)]
    [InlineData(1, -50)]
    public void CreateProductDto_RejectsNonPositiveQuantityOrPrice(int quantity, decimal unitPrice)
    {
        var dto = new CreateProductDto
        {
            Name = "Test Item",
            Quantity = quantity,
            UnitPrice = unitPrice
        };

        var results = new List<ValidationResult>();
        var isValid = Validator.TryValidateObject(dto, new ValidationContext(dto), results, validateAllProperties: true);

        Assert.False(isValid);
        Assert.NotEmpty(results);
    }

    [Theory]
    [InlineData("", "Brake Pad", 1, 100)]
    [InlineData("تيل فرامل", "", 1, 100)]
    [InlineData("تيل فرامل", "Brake Pad", 0, 100)]
    [InlineData("تيل فرامل", "Brake Pad", 1, 0)]
    public void CreateCatalogItemDto_RequiresBothNamesAndPositiveValues(
        string nameAr,
        string nameEn,
        int defaultQuantity,
        decimal unitPrice)
    {
        var dto = new CreateCatalogItemDto
        {
            NameAr = nameAr,
            NameEn = nameEn,
            DefaultQuantity = defaultQuantity,
            UnitPrice = unitPrice
        };

        var results = new List<ValidationResult>();
        var isValid = Validator.TryValidateObject(dto, new ValidationContext(dto), results, validateAllProperties: true);

        Assert.False(isValid);
        Assert.NotEmpty(results);
    }

    [Fact]
    public void Car_StoresVariableLengthPlateLettersAndNumbers()
    {
        var car1 = new Car
        {
            Id = 10,
            Name = "Toyota Corolla 2024",
            PlateLetters = "ر ق م",
            PlateNumbers = "1"
        };

        var car2 = new Car
        {
            Id = 11,
            Name = "Toyota Corolla 2024",
            PlateLetters = "س ج ط",
            PlateNumbers = "259412"
        };

        Assert.NotEqual(car1.PlateNumbers, car2.PlateNumbers);
        Assert.Equal("ر ق م", car1.PlateLetters);
        Assert.Equal("259412", car2.PlateNumbers);
    }
}
