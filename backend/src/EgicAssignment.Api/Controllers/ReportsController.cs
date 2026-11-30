using EgicAssignment.Core.Interfaces;
using EgicAssignment.Core.Reporting;
using Microsoft.AspNetCore.Mvc;

namespace EgicAssignment.Api.Controllers;

[ApiController]
[Route("api/reports")]
public class ReportsController(
    IReportEngineService reportEngine,
    IReportLibraryService reportLibrary,
    IReportScheduleService scheduleService) : ControllerBase
{
    [HttpGet("data-sources")]
    public async Task<ActionResult<IReadOnlyList<DataSourceSchemaDto>>> GetDataSources(CancellationToken cancellationToken)
    {
        var sources = await reportEngine.GetDataSourcesAsync(cancellationToken);
        return Ok(sources);
    }

    [HttpGet("prompt-template/{dataSource}")]
    public async Task<ActionResult<PromptTemplateDto>> GetPromptTemplate(
        string dataSource,
        CancellationToken cancellationToken)
    {
        var dto = await reportEngine.GetPromptTemplateAsync(dataSource, cancellationToken);
        return dto is null
            ? NotFound(new { message = $"Data source '{dataSource}' is not configured." })
            : Ok(dto);
    }

    [HttpPost("validate")]
    public async Task<ActionResult<ValidateReportResponseDto>> Validate(
        [FromBody] ValidateReportRequestDto request,
        CancellationToken cancellationToken)
    {
        var validation = await reportEngine.ValidateDefinitionAsync(request.RawDefinition, cancellationToken);
        return Ok(validation);
    }

    [HttpPost("execute")]
    public async Task<ActionResult<ReportExecutionResultDto>> Execute(
        [FromBody] ExecuteReportRequestDto request,
        CancellationToken cancellationToken)
    {
        try
        {
            var result = await reportEngine.ExecuteReportAsync(request, cancellationToken);
            return Ok(result);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = $"Report execution failed: {ex.Message}" });
        }
    }

    [HttpPost("export")]
    public async Task<IActionResult> Export(
        [FromBody] ExportReportRequestDto request,
        CancellationToken cancellationToken)
    {
        try
        {
            var (content, contentType, fileName) = await reportEngine.ExportReportAsync(request, cancellationToken);
            return File(content, contentType, fileName);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = $"Report export failed: {ex.Message}" });
        }
    }

    [HttpGet("library")]
    public async Task<ActionResult<IReadOnlyList<SavedReportDto>>> GetLibrary(CancellationToken cancellationToken)
    {
        var list = await reportLibrary.GetAllAsync(cancellationToken);
        return Ok(list);
    }

    [HttpPost("library")]
    public async Task<ActionResult<SavedReportDto>> SaveToLibrary(
        [FromBody] SaveReportRequestDto request,
        CancellationToken cancellationToken)
    {
        try
        {
            var saved = await reportLibrary.SaveAsync(request, cancellationToken);
            return Ok(saved);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPut("library/{id:int}/rename")]
    public async Task<ActionResult<SavedReportDto>> RenameSavedReport(
        int id,
        [FromBody] RenameSavedReportDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var updated = await reportLibrary.RenameAsync(id, dto.Name, cancellationToken);
            return updated is null ? NotFound() : Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("library/{id:int}/duplicate")]
    public async Task<ActionResult<SavedReportDto>> DuplicateSavedReport(int id, CancellationToken cancellationToken)
    {
        var duplicate = await reportLibrary.DuplicateAsync(id, cancellationToken);
        return duplicate is null ? NotFound() : Ok(duplicate);
    }

    [HttpDelete("library/{id:int}")]
    public async Task<IActionResult> DeleteSavedReport(int id, CancellationToken cancellationToken)
    {
        var deleted = await reportLibrary.DeleteAsync(id, cancellationToken);
        return deleted ? NoContent() : NotFound();
    }

    [HttpGet("schedules")]
    public async Task<ActionResult<IReadOnlyList<ReportScheduleDto>>> GetSchedules(CancellationToken cancellationToken)
    {
        var list = await scheduleService.GetAllAsync(cancellationToken);
        return Ok(list);
    }

    [HttpPost("schedules")]
    public async Task<ActionResult<ReportScheduleDto>> CreateSchedule(
        [FromBody] UpsertReportScheduleDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var created = await scheduleService.CreateAsync(dto, cancellationToken);
            return Ok(created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPut("schedules/{id:int}")]
    public async Task<ActionResult<ReportScheduleDto>> UpdateSchedule(
        int id,
        [FromBody] UpsertReportScheduleDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var updated = await scheduleService.UpdateAsync(id, dto, cancellationToken);
            return updated is null ? NotFound() : Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("schedules/{id:int}/pause")]
    public async Task<ActionResult<ReportScheduleDto>> PauseSchedule(int id, CancellationToken cancellationToken)
    {
        var updated = await scheduleService.SetPausedAsync(id, true, cancellationToken);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpPost("schedules/{id:int}/resume")]
    public async Task<ActionResult<ReportScheduleDto>> ResumeSchedule(int id, CancellationToken cancellationToken)
    {
        var updated = await scheduleService.SetPausedAsync(id, false, cancellationToken);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpPost("schedules/{id:int}/send-now")]
    public async Task<ActionResult<ReportScheduleRunDto>> SendTestEmailNow(int id, CancellationToken cancellationToken)
    {
        try
        {
            var run = await scheduleService.TriggerNowAsync(id, "test", cancellationToken);
            return Ok(run);
        }
        catch (KeyNotFoundException)
        {
            return NotFound();
        }
    }

    [HttpPost("schedules/{id:int}/retry")]
    public async Task<ActionResult<ReportScheduleRunDto>> RetrySchedule(int id, CancellationToken cancellationToken)
    {
        try
        {
            var run = await scheduleService.TriggerNowAsync(id, "retry", cancellationToken);
            return Ok(run);
        }
        catch (KeyNotFoundException)
        {
            return NotFound();
        }
    }

    [HttpDelete("schedules/{id:int}")]
    public async Task<IActionResult> DeleteSchedule(int id, CancellationToken cancellationToken)
    {
        var deleted = await scheduleService.DeleteAsync(id, cancellationToken);
        return deleted ? NoContent() : NotFound();
    }
}
