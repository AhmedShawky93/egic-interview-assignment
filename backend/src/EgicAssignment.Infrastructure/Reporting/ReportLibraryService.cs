using EgicAssignment.Core.Entities;
using EgicAssignment.Core.Interfaces;
using EgicAssignment.Core.Reporting;
using EgicAssignment.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace EgicAssignment.Infrastructure.Reporting;

public class ReportLibraryService(
    AppDbContext context,
    IReportEngineService reportEngine) : IReportLibraryService
{
    public async Task<IReadOnlyList<SavedReportDto>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        return await context.SavedReports
            .AsNoTracking()
            .OrderByDescending(r => r.UpdatedAtUtc)
            .Select(r => new SavedReportDto(r.Id, r.Name, r.DataSource, r.DefinitionJson, r.CreatedAtUtc, r.UpdatedAtUtc))
            .ToListAsync(cancellationToken);
    }

    public async Task<SavedReportDto> SaveAsync(SaveReportRequestDto request, CancellationToken cancellationToken = default)
    {
        var validation = await reportEngine.ValidateDefinitionAsync(request.RawDefinition, cancellationToken);
        if (!validation.IsValid || validation.NormalizedDefinition is null || validation.NormalizedJson is null)
        {
            var msg = string.Join(" | ", validation.Errors.Select(e => $"{e.Field}: {e.Message}"));
            throw new ArgumentException($"Cannot save an invalid Report Definition: {msg}");
        }

        var def = validation.NormalizedDefinition;
        var finalName = string.IsNullOrWhiteSpace(request.Name) ? def.Name.Trim() : request.Name.Trim();
        def.Name = finalName;

        var reserialized = System.Text.Json.JsonSerializer.Serialize(def, new System.Text.Json.JsonSerializerOptions
        {
            PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase,
            WriteIndented = true
        });

        var entity = new SavedReport
        {
            Name = finalName,
            DataSource = def.DataSource,
            DefinitionJson = reserialized,
            CreatedAtUtc = DateTime.UtcNow,
            UpdatedAtUtc = DateTime.UtcNow
        };

        context.SavedReports.Add(entity);
        await context.SaveChangesAsync(cancellationToken);

        return new SavedReportDto(entity.Id, entity.Name, entity.DataSource, entity.DefinitionJson, entity.CreatedAtUtc, entity.UpdatedAtUtc);
    }

    public async Task<SavedReportDto?> RenameAsync(int id, string newName, CancellationToken cancellationToken = default)
    {
        var trimmed = newName?.Trim() ?? string.Empty;
        if (trimmed.Length < 2)
        {
            throw new ArgumentException("Report name must be at least 2 characters.");
        }

        var entity = await context.SavedReports.FirstOrDefaultAsync(r => r.Id == id, cancellationToken);
        if (entity is null)
        {
            return null;
        }

        var (def, _) = ReportDataProcessor.ParseAndValidateStructure(entity.DefinitionJson);
        if (def is not null)
        {
            def.Name = trimmed;
            entity.DefinitionJson = System.Text.Json.JsonSerializer.Serialize(def, new System.Text.Json.JsonSerializerOptions
            {
                PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase,
                WriteIndented = true
            });
        }

        entity.Name = trimmed;
        entity.UpdatedAtUtc = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);

        return new SavedReportDto(entity.Id, entity.Name, entity.DataSource, entity.DefinitionJson, entity.CreatedAtUtc, entity.UpdatedAtUtc);
    }

    public async Task<SavedReportDto?> DuplicateAsync(int id, CancellationToken cancellationToken = default)
    {
        var source = await context.SavedReports.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id, cancellationToken);
        if (source is null)
        {
            return null;
        }

        var copyName = $"{source.Name} (Copy)";
        var (def, _) = ReportDataProcessor.ParseAndValidateStructure(source.DefinitionJson);
        var copyJson = source.DefinitionJson;
        if (def is not null)
        {
            def.Name = copyName;
            copyJson = System.Text.Json.JsonSerializer.Serialize(def, new System.Text.Json.JsonSerializerOptions
            {
                PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase,
                WriteIndented = true
            });
        }

        var duplicate = new SavedReport
        {
            Name = copyName,
            DataSource = source.DataSource,
            DefinitionJson = copyJson,
            CreatedAtUtc = DateTime.UtcNow,
            UpdatedAtUtc = DateTime.UtcNow
        };

        context.SavedReports.Add(duplicate);
        await context.SaveChangesAsync(cancellationToken);

        return new SavedReportDto(duplicate.Id, duplicate.Name, duplicate.DataSource, duplicate.DefinitionJson, duplicate.CreatedAtUtc, duplicate.UpdatedAtUtc);
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken cancellationToken = default)
    {
        var entity = await context.SavedReports.FirstOrDefaultAsync(r => r.Id == id, cancellationToken);
        if (entity is null)
        {
            return false;
        }

        context.SavedReports.Remove(entity);
        await context.SaveChangesAsync(cancellationToken);
        return true;
    }
}
