using EgicAssignment.Core.DTOs;
using EgicAssignment.Core.Entities;
using EgicAssignment.Core.Interfaces;
using EgicAssignment.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace EgicAssignment.Infrastructure.Services;

public class CatalogService(AppDbContext context) : ICatalogService
{
    public async Task<IReadOnlyList<CatalogItemDto>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        return await context.CatalogItems
            .AsNoTracking()
            .OrderBy(c => c.Id)
            .Select(c => new CatalogItemDto(c.Id, c.NameAr, c.NameEn, c.DefaultQuantity, c.UnitPrice))
            .ToListAsync(cancellationToken);
    }

    public async Task<CatalogItemDto> CreateAsync(CreateCatalogItemDto dto, CancellationToken cancellationToken = default)
    {
        var nameAr = dto.NameAr.Trim();
        var nameEn = dto.NameEn.Trim();

        if (string.IsNullOrWhiteSpace(nameAr) || string.IsNullOrWhiteSpace(nameEn))
        {
            throw new ArgumentException("Both Arabic and English product names are required.");
        }

        if (dto.DefaultQuantity <= 0)
        {
            throw new ArgumentException("Default quantity must be a positive integer greater than zero.");
        }

        if (dto.UnitPrice <= 0)
        {
            throw new ArgumentException("Unit price must be a positive number greater than zero.");
        }

        var entity = new CatalogItem
        {
            NameAr = nameAr,
            NameEn = nameEn,
            DefaultQuantity = dto.DefaultQuantity,
            UnitPrice = decimal.Round(dto.UnitPrice, 2, MidpointRounding.AwayFromZero)
        };

        context.CatalogItems.Add(entity);
        await context.SaveChangesAsync(cancellationToken);

        return new CatalogItemDto(entity.Id, entity.NameAr, entity.NameEn, entity.DefaultQuantity, entity.UnitPrice);
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken cancellationToken = default)
    {
        var entity = await context.CatalogItems.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (entity is null)
        {
            return false;
        }

        context.CatalogItems.Remove(entity);
        await context.SaveChangesAsync(cancellationToken);
        return true;
    }
}
