using EgicAssignment.Core.DTOs;
using EgicAssignment.Core.Entities;
using EgicAssignment.Core.Interfaces;
using EgicAssignment.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace EgicAssignment.Infrastructure.Services;

public class LocationService(AppDbContext context) : ILocationService
{
    public async Task<IReadOnlyList<TraderLocationDto>> GetLocationsAsync(
        string? search,
        CancellationToken cancellationToken = default)
    {
        var query = context.TraderLocations.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(l =>
                l.ShopName.Contains(term) ||
                l.SalCode.ToString().Contains(term));
        }

        return await query
            .OrderBy(l => l.SalCode)
            .Select(l => new TraderLocationDto(l.Id, l.SalCode, l.ShopName, l.Latitude, l.Longitude))
            .ToListAsync(cancellationToken);
    }

    public async Task<TraderLocationDto> CreateLocationAsync(
        CreateTraderLocationDto dto,
        CancellationToken cancellationToken = default)
    {
        var trimmedName = dto.ShopName.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            throw new ArgumentException("Location name is required.");
        }

        if (dto.Latitude is < -90 or > 90 || double.IsNaN(dto.Latitude))
        {
            throw new ArgumentException("Latitude must be between -90 and 90.");
        }

        if (dto.Longitude is < -180 or > 180 || double.IsNaN(dto.Longitude))
        {
            throw new ArgumentException("Longitude must be between -180 and 180.");
        }

        int salCode;
        if (dto.SalCode is > 0)
        {
            salCode = dto.SalCode.Value;
            var exists = await context.TraderLocations.AnyAsync(l => l.SalCode == salCode, cancellationToken);
            if (exists)
            {
                throw new ArgumentException($"SAL Code '{salCode}' is already assigned to another location.");
            }
        }
        else
        {
            var maxCode = await context.TraderLocations.MaxAsync(l => (int?)l.SalCode, cancellationToken) ?? 7000;
            salCode = maxCode + 1;
        }

        var entity = new TraderLocation
        {
            SalCode = salCode,
            ShopName = trimmedName,
            Latitude = dto.Latitude,
            Longitude = dto.Longitude
        };

        context.TraderLocations.Add(entity);
        await context.SaveChangesAsync(cancellationToken);

        return new TraderLocationDto(entity.Id, entity.SalCode, entity.ShopName, entity.Latitude, entity.Longitude);
    }

    public async Task<bool> DeleteLocationAsync(int id, CancellationToken cancellationToken = default)
    {
        var entity = await context.TraderLocations.FirstOrDefaultAsync(l => l.Id == id, cancellationToken);
        if (entity is null)
        {
            return false;
        }

        context.TraderLocations.Remove(entity);
        await context.SaveChangesAsync(cancellationToken);
        return true;
    }
}
