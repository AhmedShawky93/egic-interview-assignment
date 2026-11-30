using System.Globalization;
using System.Net;
using System.Text.Json;
using EgicAssignment.Core.Entities;
using EgicAssignment.Core.Interfaces;
using EgicAssignment.Core.Reporting;
using EgicAssignment.Infrastructure.Data;
using Hangfire;
using Microsoft.EntityFrameworkCore;

namespace EgicAssignment.Infrastructure.Reporting;

public class ReportScheduleService(
    AppDbContext context,
    IReportEngineService reportEngine,
    EmailSenderService emailSender,
    IBackgroundJobClient backgroundJobClient,
    IRecurringJobManager recurringJobManager) : IReportScheduleService
{
    private static readonly Dictionary<string, string> IanaToWindowsTimeZoneMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Africa/Cairo"] = "Egypt Standard Time",
        ["UTC"] = "UTC",
        ["Etc/UTC"] = "UTC",
        ["Europe/London"] = "GMT Standard Time",
        ["Asia/Riyadh"] = "Arab Standard Time",
        ["Asia/Dubai"] = "Arabian Standard Time"
    };

    public async Task<IReadOnlyList<ReportScheduleDto>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        var list = await context.ReportSchedules
            .AsNoTracking()
            .Include(s => s.Runs.OrderByDescending(r => r.StartedAtUtc).Take(20))
            .OrderByDescending(s => s.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        return list.Select(MapSchedule).ToList();
    }

    public async Task<ReportScheduleDto> CreateAsync(UpsertReportScheduleDto dto, CancellationToken cancellationToken = default)
    {
        var entity = await BuildValidatedEntityAsync(new ReportSchedule(), dto, cancellationToken);
        context.ReportSchedules.Add(entity);
        await context.SaveChangesAsync(cancellationToken);

        RegisterHangfireSchedule(entity);
        await context.SaveChangesAsync(cancellationToken);

        return MapSchedule(entity);
    }

    public async Task<ReportScheduleDto?> UpdateAsync(int id, UpsertReportScheduleDto dto, CancellationToken cancellationToken = default)
    {
        var existing = await context.ReportSchedules
            .Include(s => s.Runs.OrderByDescending(r => r.StartedAtUtc).Take(20))
            .FirstOrDefaultAsync(s => s.Id == id, cancellationToken);

        if (existing is null)
        {
            return null;
        }

        RemoveHangfireSchedule(existing);
        await BuildValidatedEntityAsync(existing, dto, cancellationToken);
        if (!existing.IsPaused)
        {
            existing.Status = "pending";
            existing.LastError = null;
            RegisterHangfireSchedule(existing);
        }

        await context.SaveChangesAsync(cancellationToken);
        return MapSchedule(existing);
    }

    public async Task<ReportScheduleDto?> SetPausedAsync(int id, bool isPaused, CancellationToken cancellationToken = default)
    {
        var entity = await context.ReportSchedules
            .Include(s => s.Runs.OrderByDescending(r => r.StartedAtUtc).Take(20))
            .FirstOrDefaultAsync(s => s.Id == id, cancellationToken);

        if (entity is null)
        {
            return null;
        }

        entity.IsPaused = isPaused;
        if (isPaused)
        {
            RemoveHangfireSchedule(entity);
            entity.NextRunAtUtc = null;
        }
        else
        {
            entity.Status = "pending";
            entity.LastError = null;
            entity.NextRunAtUtc = ComputeNextRunUtc(entity.RunAtLocal, entity.TimeZone, entity.Repeat, DateTime.UtcNow);
            RegisterHangfireSchedule(entity);
        }

        await context.SaveChangesAsync(cancellationToken);
        return MapSchedule(entity);
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken cancellationToken = default)
    {
        var entity = await context.ReportSchedules.FirstOrDefaultAsync(s => s.Id == id, cancellationToken);
        if (entity is null)
        {
            return false;
        }

        RemoveHangfireSchedule(entity);
        context.ReportSchedules.Remove(entity);
        await context.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<ReportScheduleRunDto> TriggerNowAsync(int id, string triggerType, CancellationToken cancellationToken = default)
    {
        var exists = await context.ReportSchedules.AnyAsync(s => s.Id == id, cancellationToken);
        if (!exists)
        {
            throw new KeyNotFoundException($"Schedule {id} was not found.");
        }

        return await RunAndSendEmailInternalAsync(id, triggerType, cancellationToken);
    }

    [AutomaticRetry(Attempts = 0)]
    public async Task ExecuteScheduledJobAsync(int scheduleId, CancellationToken cancellationToken = default)
    {
        var schedule = await context.ReportSchedules.AsNoTracking().FirstOrDefaultAsync(s => s.Id == scheduleId, cancellationToken);
        if (schedule is null || schedule.IsPaused)
        {
            return;
        }

        await RunAndSendEmailInternalAsync(scheduleId, "scheduled", cancellationToken);
    }

    public async Task SyncAllRecurringJobsAsync(CancellationToken cancellationToken = default)
    {
        var active = await context.ReportSchedules
            .Where(s => !s.IsPaused)
            .ToListAsync(cancellationToken);

        var nowUtc = DateTime.UtcNow;
        foreach (var schedule in active)
        {
            if (schedule.Repeat.Equals("once", StringComparison.OrdinalIgnoreCase) &&
                schedule.Status.Equals("sent", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            schedule.NextRunAtUtc = ComputeNextRunUtc(schedule.RunAtLocal, schedule.TimeZone, schedule.Repeat, nowUtc);
            RegisterHangfireSchedule(schedule);
        }

        if (active.Count > 0)
        {
            await context.SaveChangesAsync(cancellationToken);
        }
    }

    private async Task<ReportScheduleRunDto> RunAndSendEmailInternalAsync(
        int scheduleId,
        string triggerType,
        CancellationToken cancellationToken)
    {
        var schedule = await context.ReportSchedules.FirstOrDefaultAsync(s => s.Id == scheduleId, cancellationToken)
                       ?? throw new KeyNotFoundException($"Schedule {scheduleId} was not found.");

        var startedAt = DateTime.UtcNow;
        var recipientsList = EmailSenderService.ParseAndValidateEmails([schedule.Recipients]);

        var runRecord = new ReportScheduleRun
        {
            ReportScheduleId = schedule.Id,
            TriggerType = triggerType,
            StartedAtUtc = startedAt,
            Recipients = schedule.Recipients,
            OutputFormat = schedule.OutputFormat
        };

        try
        {
            var paramValues = string.IsNullOrWhiteSpace(schedule.ParameterValuesJson)
                ? null
                : JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(schedule.ParameterValuesJson);

            var filters = string.IsNullOrWhiteSpace(schedule.FiltersJson)
                ? null
                : JsonSerializer.Deserialize<List<ReportFilterSpec>>(schedule.FiltersJson, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                });

            var sort = string.IsNullOrWhiteSpace(schedule.SortJson)
                ? null
                : JsonSerializer.Deserialize<List<ReportSortSpec>>(schedule.SortJson, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                });

            var execRequest = new ExportReportRequestDto
            {
                RawDefinition = schedule.DefinitionJson,
                ParameterValues = paramValues,
                Filters = filters,
                Sort = sort,
                IncludeAiSummary = schedule.IncludeAiSummary,
                Format = schedule.OutputFormat
            };

            var execResult = await reportEngine.ExecuteReportAsync(execRequest, cancellationToken);
            var (fileBytes, contentType, fileName) = ReportExportBuilder.BuildExport(execResult, schedule.OutputFormat);

            var htmlBody = BuildEmailHtmlBody(execResult, fileName);
            await emailSender.SendReportEmailAsync(
                recipientsList,
                schedule.Subject,
                htmlBody,
                fileBytes,
                fileName,
                contentType,
                cancellationToken);

            var completedAt = DateTime.UtcNow;
            runRecord.CompletedAtUtc = completedAt;
            runRecord.Status = "sent";
            runRecord.AttachmentFileName = fileName;
            runRecord.RowCount = execResult.FilteredRowCount;

            schedule.LastRunAtUtc = completedAt;
            schedule.Status = "sent";
            schedule.LastError = null;
            schedule.NextRunAtUtc = schedule.Repeat.Equals("once", StringComparison.OrdinalIgnoreCase) && triggerType == "scheduled"
                ? null
                : ComputeNextRunUtc(schedule.RunAtLocal, schedule.TimeZone, schedule.Repeat, completedAt);
        }
        catch (Exception ex)
        {
            var completedAt = DateTime.UtcNow;
            runRecord.CompletedAtUtc = completedAt;
            runRecord.Status = "failed";
            runRecord.ErrorMessage = ex.Message;

            schedule.LastRunAtUtc = completedAt;
            schedule.Status = "failed";
            schedule.LastError = ex.Message;
            if (!schedule.Repeat.Equals("once", StringComparison.OrdinalIgnoreCase))
            {
                schedule.NextRunAtUtc = ComputeNextRunUtc(schedule.RunAtLocal, schedule.TimeZone, schedule.Repeat, completedAt);
            }
        }

        context.ReportScheduleRuns.Add(runRecord);
        await context.SaveChangesAsync(cancellationToken);

        return MapRun(runRecord);
    }

    private async Task<ReportSchedule> BuildValidatedEntityAsync(
        ReportSchedule entity,
        UpsertReportScheduleDto dto,
        CancellationToken cancellationToken)
    {
        var validation = await reportEngine.ValidateDefinitionAsync(dto.RawDefinition, cancellationToken);
        if (!validation.IsValid || validation.NormalizedDefinition is null || validation.NormalizedJson is null)
        {
            var msg = string.Join(" | ", validation.Errors.Select(e => $"{e.Field}: {e.Message}"));
            throw new ArgumentException($"Invalid Report Definition: {msg}");
        }

        var def = validation.NormalizedDefinition;
        var validEmails = EmailSenderService.ParseAndValidateEmails(
            dto.Recipients is { Count: > 0 } ? dto.Recipients : def.Schedule?.Recipients);

        var repeat = (string.IsNullOrWhiteSpace(dto.Repeat) ? def.Schedule?.Repeat : dto.Repeat)?.Trim().ToLowerInvariant() ?? "once";
        if (repeat is not ("once" or "daily" or "weekly"))
        {
            throw new ArgumentException("Schedule repeat must be 'once', 'daily', or 'weekly'.");
        }

        var runAtRaw = string.IsNullOrWhiteSpace(dto.RunAt) ? def.Schedule?.RunAt ?? string.Empty : dto.RunAt.Trim();
        if (!DateTime.TryParse(runAtRaw, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var parsedLocal))
        {
            throw new ArgumentException("A valid schedule date and time (e.g. 2026-12-07T09:00) is required.");
        }

        var tzId = string.IsNullOrWhiteSpace(dto.TimeZone) ? def.Schedule?.TimeZone ?? "Africa/Cairo" : dto.TimeZone.Trim();
        _ = ResolveTimeZone(tzId);

        var rawFormat = (dto.OutputFormat ?? def.Output?.Format ?? "pdf").Trim().ToLowerInvariant();
        if (rawFormat == "screen" || rawFormat is not ("pdf" or "excel" or "csv"))
        {
            rawFormat = "pdf";
        }

        var subject = string.IsNullOrWhiteSpace(dto.Subject)
            ? (!string.IsNullOrWhiteSpace(def.Schedule?.Subject) ? def.Schedule.Subject : $"Scheduled Report: {def.Name}")
            : dto.Subject.Trim();

        entity.SavedReportId = dto.SavedReportId;
        entity.ReportName = string.IsNullOrWhiteSpace(dto.ReportName) ? def.Name : dto.ReportName.Trim();
        entity.DefinitionJson = validation.NormalizedJson;
        entity.ParameterValuesJson = dto.ParameterValues is not null
            ? JsonSerializer.Serialize(dto.ParameterValues)
            : "{}";
        entity.FiltersJson = JsonSerializer.Serialize(dto.Filters ?? def.Filters ?? []);
        entity.SortJson = dto.Sort is not null ? JsonSerializer.Serialize(dto.Sort) : null;
        entity.OutputFormat = rawFormat;
        entity.IncludeAiSummary = dto.IncludeAiSummary || (def.Output?.AiSummary == true);
        entity.Recipients = string.Join(", ", validEmails);
        entity.Subject = subject;
        entity.RunAtLocal = parsedLocal.ToString("yyyy-MM-ddTHH:mm", CultureInfo.InvariantCulture);
        entity.TimeZone = tzId;
        entity.Repeat = repeat;
        entity.NextRunAtUtc = ComputeNextRunUtc(entity.RunAtLocal, entity.TimeZone, entity.Repeat, DateTime.UtcNow);
        if (string.IsNullOrWhiteSpace(entity.Status))
        {
            entity.Status = "pending";
        }

        return entity;
    }

    private void RegisterHangfireSchedule(ReportSchedule entity)
    {
        if (entity.IsPaused)
        {
            return;
        }

        var recurringId = $"report-schedule-{entity.Id}";
        var tz = ResolveTimeZone(entity.TimeZone);
        var localDt = DateTime.Parse(entity.RunAtLocal, CultureInfo.InvariantCulture);

        if (entity.Repeat.Equals("daily", StringComparison.OrdinalIgnoreCase))
        {
            var cron = $"{localDt.Minute} {localDt.Hour} * * *";
            recurringJobManager.AddOrUpdate<IReportScheduleService>(
                recurringId,
                svc => svc.ExecuteScheduledJobAsync(entity.Id, CancellationToken.None),
                cron,
                new RecurringJobOptions { TimeZone = tz });
            entity.HangfireJobId = recurringId;
        }
        else if (entity.Repeat.Equals("weekly", StringComparison.OrdinalIgnoreCase))
        {
            var dow = (int)localDt.DayOfWeek;
            var cron = $"{localDt.Minute} {localDt.Hour} * * {dow}";
            recurringJobManager.AddOrUpdate<IReportScheduleService>(
                recurringId,
                svc => svc.ExecuteScheduledJobAsync(entity.Id, CancellationToken.None),
                cron,
                new RecurringJobOptions { TimeZone = tz });
            entity.HangfireJobId = recurringId;
        }
        else
        {
            recurringJobManager.RemoveIfExists(recurringId);
            var runUtc = ConvertLocalToUtc(localDt, tz);
            var delay = runUtc > DateTime.UtcNow ? runUtc - DateTime.UtcNow : TimeSpan.FromSeconds(5);
            entity.HangfireJobId = backgroundJobClient.Schedule<IReportScheduleService>(
                svc => svc.ExecuteScheduledJobAsync(entity.Id, CancellationToken.None),
                delay);
        }
    }

    private void RemoveHangfireSchedule(ReportSchedule entity)
    {
        recurringJobManager.RemoveIfExists($"report-schedule-{entity.Id}");
        if (!string.IsNullOrWhiteSpace(entity.HangfireJobId) &&
            !entity.HangfireJobId.StartsWith("report-schedule-", StringComparison.Ordinal))
        {
            backgroundJobClient.Delete(entity.HangfireJobId);
        }
        entity.HangfireJobId = null;
    }

    private static DateTime? ComputeNextRunUtc(string runAtLocal, string timeZoneId, string repeat, DateTime referenceUtc)
    {
        if (!DateTime.TryParse(runAtLocal, CultureInfo.InvariantCulture, DateTimeStyles.None, out var baseLocal))
        {
            return null;
        }

        var tz = ResolveTimeZone(timeZoneId);
        var candidateUtc = ConvertLocalToUtc(baseLocal, tz);

        if (repeat.Equals("once", StringComparison.OrdinalIgnoreCase))
        {
            return candidateUtc;
        }

        var step = repeat.Equals("weekly", StringComparison.OrdinalIgnoreCase)
            ? TimeSpan.FromDays(7)
            : TimeSpan.FromDays(1);

        var nextLocal = baseLocal;
        while (ConvertLocalToUtc(nextLocal, tz) <= referenceUtc)
        {
            nextLocal = nextLocal.Add(step);
        }

        return ConvertLocalToUtc(nextLocal, tz);
    }

    private static DateTime ConvertLocalToUtc(DateTime unspecifiedLocal, TimeZoneInfo tz)
    {
        var clean = DateTime.SpecifyKind(unspecifiedLocal, DateTimeKind.Unspecified);
        if (tz.IsInvalidTime(clean))
        {
            clean = clean.AddHours(1);
        }
        return TimeZoneInfo.ConvertTimeToUtc(clean, tz);
    }

    private static TimeZoneInfo ResolveTimeZone(string tzId)
    {
        if (TimeZoneInfo.TryFindSystemTimeZoneById(tzId, out var direct))
        {
            return direct;
        }

        if (IanaToWindowsTimeZoneMap.TryGetValue(tzId, out var winId) &&
            TimeZoneInfo.TryFindSystemTimeZoneById(winId, out var mapped))
        {
            return mapped;
        }

        throw new ArgumentException($"Unsupported time zone '{tzId}'. Example valid values: Africa/Cairo, UTC, Europe/London.");
    }

    private static string BuildEmailHtmlBody(ReportExecutionResultDto report, string attachmentName)
    {
        var encodedTitle = WebUtility.HtmlEncode(report.ReportName);
        var paramsText = report.AppliedParameters.Count == 0
            ? "None"
            : WebUtility.HtmlEncode(string.Join(", ", report.AppliedParameters.Select(kvp => $"{kvp.Key} = {kvp.Value}")));
        var filtersText = report.AppliedFilters.Count == 0
            ? "None"
            : WebUtility.HtmlEncode(string.Join("; ", report.AppliedFilters));

        var aiBlock = string.IsNullOrWhiteSpace(report.AiSummary)
            ? string.Empty
            : $"<div style=\"margin-top:12px;padding:10px 12px;border-left:4px solid #146C3B;background:#F1F8F4;\"><strong>{WebUtility.HtmlEncode(report.AiSummaryProvider ?? "AI-generated")}:</strong><p style=\"margin:6px 0 0 0;\">{WebUtility.HtmlEncode(report.AiSummary)}</p></div>";

        return $"""
            <div style="font-family:Segoe UI,Arial,sans-serif;color:#0F172A;line-height:1.6;">
              <h2 style="color:#146C3B;margin-bottom:4px;">{encodedTitle}</h2>
              <p style="margin:0;color:#475569;font-size:13px;">
                Data Source: <strong>{WebUtility.HtmlEncode(report.DataSource)}</strong> |
                Generated: <strong>{report.GeneratedAtUtc:yyyy-MM-dd HH:mm:ss} UTC</strong> |
                Filtered Rows: <strong>{report.FilteredRowCount}</strong>
              </p>
              <p style="font-size:13px;margin-top:8px;">
                <strong>Parameters:</strong> {paramsText}<br/>
                <strong>Filters:</strong> {filtersText}
              </p>
              {aiBlock}
              <p style="font-size:13px;margin-top:14px;">
                The generated report is attached as <strong>{WebUtility.HtmlEncode(attachmentName)}</strong>.
              </p>
            </div>
            """;
    }

    private static ReportScheduleDto MapSchedule(ReportSchedule s) =>
        new(
            Id: s.Id,
            SavedReportId: s.SavedReportId,
            ReportName: s.ReportName,
            DefinitionJson: s.DefinitionJson,
            ParameterValuesJson: s.ParameterValuesJson,
            FiltersJson: s.FiltersJson,
            SortJson: s.SortJson,
            OutputFormat: s.OutputFormat,
            IncludeAiSummary: s.IncludeAiSummary,
            Recipients: s.Recipients.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries),
            Subject: s.Subject,
            RunAtLocal: s.RunAtLocal,
            TimeZone: s.TimeZone,
            Repeat: s.Repeat,
            IsPaused: s.IsPaused,
            Status: s.Status,
            LastError: s.LastError,
            LastRunAtUtc: s.LastRunAtUtc,
            NextRunAtUtc: s.NextRunAtUtc,
            CreatedAtUtc: s.CreatedAtUtc,
            RecentRuns: s.Runs.OrderByDescending(r => r.StartedAtUtc).Select(MapRun).ToList());

    private static ReportScheduleRunDto MapRun(ReportScheduleRun r) =>
        new(
            Id: r.Id,
            ReportScheduleId: r.ReportScheduleId,
            TriggerType: r.TriggerType,
            StartedAtUtc: r.StartedAtUtc,
            CompletedAtUtc: r.CompletedAtUtc,
            Status: r.Status,
            Recipients: r.Recipients,
            OutputFormat: r.OutputFormat,
            AttachmentFileName: r.AttachmentFileName,
            RowCount: r.RowCount,
            ErrorMessage: r.ErrorMessage);
}
