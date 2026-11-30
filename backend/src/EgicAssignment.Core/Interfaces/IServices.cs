using EgicAssignment.Core.DTOs;
using EgicAssignment.Core.Reporting;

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

public interface IReportEngineService
{
    Task<IReadOnlyList<DataSourceSchemaDto>> GetDataSourcesAsync(CancellationToken cancellationToken = default);
    Task<PromptTemplateDto?> GetPromptTemplateAsync(string dataSourceName, CancellationToken cancellationToken = default);
    Task<ValidateReportResponseDto> ValidateDefinitionAsync(string rawDefinition, CancellationToken cancellationToken = default);
    Task<ReportExecutionResultDto> ExecuteReportAsync(ExecuteReportRequestDto request, CancellationToken cancellationToken = default);
    Task<(byte[] Content, string ContentType, string FileName)> ExportReportAsync(ExportReportRequestDto request, CancellationToken cancellationToken = default);
}

public interface IReportLibraryService
{
    Task<IReadOnlyList<SavedReportDto>> GetAllAsync(CancellationToken cancellationToken = default);
    Task<SavedReportDto> SaveAsync(SaveReportRequestDto request, CancellationToken cancellationToken = default);
    Task<SavedReportDto?> RenameAsync(int id, string newName, CancellationToken cancellationToken = default);
    Task<SavedReportDto?> DuplicateAsync(int id, CancellationToken cancellationToken = default);
    Task<bool> DeleteAsync(int id, CancellationToken cancellationToken = default);
}

public interface IReportScheduleService
{
    Task<IReadOnlyList<ReportScheduleDto>> GetAllAsync(CancellationToken cancellationToken = default);
    Task<ReportScheduleDto> CreateAsync(UpsertReportScheduleDto dto, CancellationToken cancellationToken = default);
    Task<ReportScheduleDto?> UpdateAsync(int id, UpsertReportScheduleDto dto, CancellationToken cancellationToken = default);
    Task<ReportScheduleDto?> SetPausedAsync(int id, bool isPaused, CancellationToken cancellationToken = default);
    Task<bool> DeleteAsync(int id, CancellationToken cancellationToken = default);
    Task<ReportScheduleRunDto> TriggerNowAsync(int id, string triggerType, CancellationToken cancellationToken = default);
    Task ExecuteScheduledJobAsync(int scheduleId, CancellationToken cancellationToken = default);
    Task SyncAllRecurringJobsAsync(CancellationToken cancellationToken = default);
}
