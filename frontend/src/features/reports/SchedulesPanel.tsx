import { useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Loader2,
  Mail,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { reportsApi } from '../../api/client';
import type { Language } from '../../store/useUiStore';
import type {
  ReportFilterSpec,
  ReportRepeat,
  ReportScheduleItem,
  ReportSortSpec,
  SavedReportItem,
} from '../../types/api';

interface SchedulesPanelProps {
  language: Language;
  schedules: ReportScheduleItem[];
  savedReports: SavedReportItem[];
  activeRawDefinition: string;
  activeParameterValues: Record<string, unknown>;
  activeFilters: ReportFilterSpec[];
  activeSort: ReportSortSpec[];
  activeIncludeAiSummary: boolean;
  initialScheduleDraft?: {
    savedReportId?: number | null;
    rawDefinition?: string;
    recipients?: string;
    subject?: string;
    runAt?: string;
    timeZone?: string;
    repeat?: ReportRepeat;
    outputFormat?: 'pdf' | 'excel' | 'csv';
    includeAiSummary?: boolean;
  } | null;
  onClearDraft?: () => void;
  onRefreshSchedules: () => Promise<void>;
}

const TIME_ZONES = [
  'Africa/Cairo',
  'UTC',
  'Europe/London',
  'Asia/Riyadh',
  'Asia/Dubai',
];

function defaultFutureLocalIso(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function SchedulesPanel({
  language,
  schedules,
  savedReports,
  activeRawDefinition,
  activeParameterValues,
  activeFilters,
  activeSort,
  activeIncludeAiSummary,
  initialScheduleDraft,
  onClearDraft,
  onRefreshSchedules,
}: SchedulesPanelProps) {
  const isAr = language === 'ar';

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedSavedId, setSelectedSavedId] = useState<string>(
    initialScheduleDraft?.savedReportId ? String(initialScheduleDraft.savedReportId) : ''
  );
  const [recipientsRaw, setRecipientsRaw] = useState(
    initialScheduleDraft?.recipients ?? 'manager@example.com'
  );
  const [subject, setSubject] = useState(initialScheduleDraft?.subject ?? '');
  const [runAt, setRunAt] = useState(initialScheduleDraft?.runAt ?? defaultFutureLocalIso());
  const [timeZone, setTimeZone] = useState(initialScheduleDraft?.timeZone ?? 'Africa/Cairo');
  const [repeat, setRepeat] = useState<ReportRepeat>(initialScheduleDraft?.repeat ?? 'weekly');
  const [outputFormat, setOutputFormat] = useState<'pdf' | 'excel' | 'csv'>(
    initialScheduleDraft?.outputFormat ?? 'pdf'
  );
  const [includeAiSummary, setIncludeAiSummary] = useState<boolean>(
    initialScheduleDraft?.includeAiSummary ?? activeIncludeAiSummary
  );

  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [busyScheduleId, setBusyScheduleId] = useState<number | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setSelectedSavedId('');
    setRecipientsRaw('manager@example.com');
    setSubject('');
    setRunAt(defaultFutureLocalIso());
    setTimeZone('Africa/Cairo');
    setRepeat('weekly');
    setOutputFormat('pdf');
    setIncludeAiSummary(activeIncludeAiSummary);
    setFormError(null);
    onClearDraft?.();
  };

  const handleSelectSavedReport = (idStr: string) => {
    setSelectedSavedId(idStr);
    const found = savedReports.find((r) => String(r.id) === idStr);
    if (!found) return;

    try {
      const parsed = JSON.parse(found.definitionJson) as {
        name?: string;
        output?: { format?: string; aiSummary?: boolean };
        schedule?: {
          recipients?: string[];
          subject?: string;
          runAt?: string;
          timeZone?: string;
          repeat?: ReportRepeat;
        };
      };
      if (parsed.schedule?.recipients?.length) {
        setRecipientsRaw(parsed.schedule.recipients.join(', '));
      }
      setSubject(parsed.schedule?.subject || `Scheduled Report: ${found.name}`);
      if (parsed.schedule?.runAt) setRunAt(parsed.schedule.runAt.slice(0, 16));
      if (parsed.schedule?.timeZone) setTimeZone(parsed.schedule.timeZone);
      if (parsed.schedule?.repeat) setRepeat(parsed.schedule.repeat);
      if (
        parsed.output?.format === 'pdf' ||
        parsed.output?.format === 'excel' ||
        parsed.output?.format === 'csv'
      ) {
        setOutputFormat(parsed.output.format);
      }
      if (typeof parsed.output?.aiSummary === 'boolean') {
        setIncludeAiSummary(parsed.output.aiSummary);
      }
    } catch {
      setSubject(`Scheduled Report: ${found.name}`);
    }
  };

  const startEdit = (item: ReportScheduleItem) => {
    setEditingId(item.id);
    setSelectedSavedId(item.savedReportId ? String(item.savedReportId) : '');
    setRecipientsRaw(item.recipients.join(', '));
    setSubject(item.subject);
    setRunAt(item.runAtLocal.slice(0, 16));
    setTimeZone(item.timeZone);
    setRepeat(item.repeat);
    setOutputFormat(item.outputFormat);
    setIncludeAiSummary(item.includeAiSummary);
    setFormError(null);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFeedback(null);

    const emails = recipientsRaw
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
    const invalidEmail = emails.find((em) => !emailRegex.test(em));
    if (emails.length === 0 || invalidEmail) {
      setFormError(
        invalidEmail
          ? isAr
            ? `البريد الإلكتروني غير صالح: ${invalidEmail}`
            : `Invalid email address: ${invalidEmail}`
          : isAr
          ? 'يرجى إدخال بريد إلكتروني واحد على الأقل.'
          : 'Please enter at least one recipient email address.'
      );
      return;
    }

    const chosenSaved = savedReports.find((r) => String(r.id) === selectedSavedId);
    const editingTarget = editingId ? schedules.find((s) => s.id === editingId) : null;
    const rawDef =
      chosenSaved?.definitionJson ||
      editingTarget?.definitionJson ||
      initialScheduleDraft?.rawDefinition ||
      activeRawDefinition;

    if (!rawDef || !rawDef.trim()) {
      setFormError(
        isAr
          ? 'اختر تقريراً محفوظاً من المكتبة أو افتح تقريراً في شاشة البناء أولاً.'
          : 'Select a saved report or load a report definition in the builder first.'
      );
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        savedReportId: chosenSaved ? chosenSaved.id : editingTarget?.savedReportId ?? null,
        reportName: chosenSaved?.name ?? editingTarget?.reportName,
        rawDefinition: rawDef,
        parameterValues: editingTarget
          ? (JSON.parse(editingTarget.parameterValuesJson || '{}') as Record<string, unknown>)
          : activeParameterValues,
        filters: editingTarget
          ? (JSON.parse(editingTarget.filtersJson || '[]') as ReportFilterSpec[])
          : activeFilters,
        sort: editingTarget?.sortJson
          ? (JSON.parse(editingTarget.sortJson) as ReportSortSpec[])
          : activeSort,
        outputFormat,
        includeAiSummary,
        recipients: emails,
        subject: subject.trim(),
        runAt,
        timeZone,
        repeat,
      };

      if (editingId) {
        await reportsApi.updateSchedule(editingId, payload);
      } else {
        await reportsApi.createSchedule(payload);
      }

      await onRefreshSchedules();
      resetForm();
      setFeedback({
        kind: 'ok',
        text: isAr ? 'تم حفظ الجدول الزمني بنجاح.' : 'Schedule saved successfully.',
      });
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFormError(apiMsg || (err instanceof Error ? err.message : 'Failed to save schedule.'));
    } finally {
      setIsSaving(false);
    }
  };

  const runAction = async (id: number, action: () => Promise<void>, successText?: string) => {
    setBusyScheduleId(id);
    setFeedback(null);
    try {
      await action();
      await onRefreshSchedules();
      if (successText) {
        setFeedback({ kind: 'ok', text: successText });
      }
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFeedback({
        kind: 'err',
        text: apiMsg || (err instanceof Error ? err.message : 'Action failed.'),
      });
    } finally {
      setBusyScheduleId(null);
    }
  };

  const handleTriggerSend = async (id: number, mode: 'test' | 'retry') => {
    setBusyScheduleId(id);
    setFeedback(null);
    try {
      const run =
        mode === 'test' ? await reportsApi.sendTestNow(id) : await reportsApi.retrySchedule(id);
      await onRefreshSchedules();
      setExpandedHistoryId(id);
      if (run.status === 'sent') {
        setFeedback({
          kind: 'ok',
          text: isAr
            ? `تم إرسال التقرير بنجاح إلى ${run.recipients}`
            : `Report email sent successfully to ${run.recipients}`,
        });
      } else {
        setFeedback({
          kind: 'err',
          text: run.errorMessage || (isAr ? 'فشل إرسال الإيميل.' : 'Email delivery failed.'),
        });
      }
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFeedback({
        kind: 'err',
        text: apiMsg || (err instanceof Error ? err.message : 'Email send failed.'),
      });
    } finally {
      setBusyScheduleId(null);
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4 rounded-xl border border-[#DDE3EA] bg-white p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <CalendarClock className="h-4 w-4 text-[#146C3B]" />
            <span>
              {editingId
                ? isAr
                  ? `تعديل الجدول #${editingId}`
                  : `Edit Schedule #${editingId}`
                : isAr
                ? 'إنشاء جدولة إرسال بالبريد الإلكتروني'
                : 'Create Scheduled Report Email'}
            </span>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {isAr ? 'إلغاء التعديل' : 'Cancel Edit'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {isAr ? 'اختر من التقارير المحفوظة (أو استخدم التقرير الحالي)' : 'Saved Report (or use active workspace report)'}
            </label>
            <select
              value={selectedSavedId}
              onChange={(e) => handleSelectSavedReport(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 focus:border-[#146C3B] focus:bg-white focus:outline-none"
            >
              <option value="">
                {isAr ? '-- استخدام التقرير المفتوح حالياً في شاشة البناء --' : '-- Use active report in Builder --'}
              </option>
              {savedReports.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  {r.name} ({r.dataSource})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-6">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {isAr ? 'البريد الإلكتروني للمستلمين (افصل بفاصلة)' : 'Recipient Email(s) (comma-separated)'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={recipientsRaw}
              onChange={(e) => setRecipientsRaw(e.target.value)}
              placeholder="manager@example.com, team@example.com"
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#146C3B] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-5">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {isAr ? 'عنوان الإيميل (Subject)' : 'Email Subject'}
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={isAr ? 'مثال: التقرير الأسبوعي للمبيعات' : 'e.g. Weekly Car Totals'}
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#146C3B] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {isAr ? 'تاريخ ووقت التشغيل' : 'Run Date & Time'}
            </label>
            <input
              type="datetime-local"
              dir="ltr"
              value={runAt}
              onChange={(e) => setRunAt(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-[#146C3B] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {isAr ? 'المنطقة الزمنية' : 'Time Zone'}
            </label>
            <select
              dir="ltr"
              value={timeZone}
              onChange={(e) => setTimeZone(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#146C3B] focus:outline-none"
            >
              {TIME_ZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {isAr ? 'التكرار' : 'Repeat'}
            </label>
            <select
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as ReportRepeat)}
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-[#146C3B] focus:outline-none"
            >
              <option value="once">{isAr ? 'مرة واحدة (Once)' : 'Once'}</option>
              <option value="daily">{isAr ? 'يومياً (Daily)' : 'Daily'}</option>
              <option value="weekly">{isAr ? 'أسبوعياً (Weekly)' : 'Weekly'}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600">
                {isAr ? 'صيغة المرفق:' : 'Attachment Format:'}
              </span>
              <select
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value as 'pdf' | 'excel' | 'csv')}
                className="rounded border border-[#CBD5E1] bg-slate-50 px-2 py-1 font-mono font-semibold uppercase text-slate-800"
              >
                <option value="pdf">PDF</option>
                <option value="excel">Excel (.xlsx)</option>
                <option value="csv">CSV</option>
              </select>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={includeAiSummary}
                onChange={(e) => setIncludeAiSummary(e.target.checked)}
                className="rounded border-slate-300 text-[#146C3B] focus:ring-[#146C3B]"
              />
              <span>{isAr ? 'تضمين ملخص AI في التقرير' : 'Include AI Summary'}</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#146C3B] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#0E522C] disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            <span>
              {editingId
                ? isAr
                  ? 'حفظ التعديلات'
                  : 'Update Schedule'
                : isAr
                ? 'حفظ وجدولة التقرير'
                : 'Save Schedule'}
            </span>
          </button>
        </div>

        {formError && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </form>

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border p-3.5 text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="space-y-3">
        {schedules.length === 0 ? (
          <div className="rounded-xl border border-[#DDE3EA] bg-white p-8 text-center text-sm text-slate-500">
            {isAr ? 'لا توجد جداول إرسال محفوظة بعد.' : 'No scheduled report emails yet.'}
          </div>
        ) : (
          schedules.map((sch) => {
            const isBusy = busyScheduleId === sch.id;
            const showHistory = expandedHistoryId === sch.id;

            const badgeColor = sch.isPaused
              ? 'bg-slate-100 text-slate-700 border-slate-200'
              : sch.status === 'sent'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : sch.status === 'failed'
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-amber-50 text-amber-800 border-amber-200';

            const statusLabel = sch.isPaused ? 'paused' : sch.status;

            return (
              <div
                key={sch.id}
                className="overflow-hidden rounded-xl border border-[#DDE3EA] bg-white"
              >
                <div className="flex flex-col justify-between gap-3 p-4 lg:flex-row lg:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{sch.reportName}</h4>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase ${badgeColor}`}
                      >
                        {statusLabel}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-slate-700">
                        {sch.outputFormat}
                      </span>
                      <span className="rounded bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-800">
                        {sch.repeat} • {sch.timeZone}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600">
                      <span className="font-semibold">{isAr ? 'الموضوع:' : 'Subject:'}</span>{' '}
                      {sch.subject} {' | '}
                      <span className="font-semibold">{isAr ? 'المستلمون:' : 'To:'}</span>{' '}
                      <span className="font-mono" dir="ltr">
                        {sch.recipients.join(', ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-4 font-mono text-[11px] text-slate-500" dir="ltr">
                      <span>
                        Next Run:{' '}
                        {sch.nextRunAtUtc
                          ? new Date(sch.nextRunAtUtc).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
                          : '—'}
                      </span>
                      <span>
                        Last Run:{' '}
                        {sch.lastRunAtUtc
                          ? new Date(sch.lastRunAtUtc).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
                          : 'Never'}
                      </span>
                    </div>

                    {sch.lastError && (
                      <div className="mt-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                        {sch.lastError}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTriggerSend(sch.id, 'test')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#146C3B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0E522C] disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>{isAr ? 'إرسال تجريبي الآن' : 'Send test email now'}</span>
                    </button>

                    {sch.status === 'failed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTriggerSend(sch.id, 'retry')}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{isAr ? 'إعادة المحاولة' : 'Retry'}</span>
                      </button>
                    )}

                    {sch.isPaused ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(sch.id, async () => {
                            await reportsApi.resumeSchedule(sch.id);
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isAr ? 'استئناف' : 'Resume'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(sch.id, async () => {
                            await reportsApi.pauseSchedule(sch.id);
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        <span>{isAr ? 'إيقاف مؤقت' : 'Pause'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startEdit(sch)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>{isAr ? 'تعديل' : 'Edit'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(showHistory ? null : sch.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <History className="h-3.5 w-3.5 text-[#146C3B]" />
                      <span>
                        {isAr ? 'سجل الإرسال' : 'History'} ({sch.recentRuns.length})
                      </span>
                      {showHistory ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(sch.id, async () => {
                          await reportsApi.deleteSchedule(sch.id);
                        })
                      }
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {showHistory && (
                  <div className="border-t border-slate-100 bg-slate-50/70 p-4">
                    <div className="mb-2 text-xs font-bold text-slate-700">
                      {isAr ? 'سجل تاريخ عمليات الإرسال (Run History Log)' : 'Scheduled Email Run History Log'}
                    </div>
                    {sch.recentRuns.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {isAr ? 'لم يتم تشغيل هذا الجدول بعد.' : 'No delivery runs recorded yet.'}
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="w-full min-w-[560px] text-start text-xs">
                          <thead className="bg-slate-100 text-slate-600">
                            <tr>
                              <th className="px-3 py-2 text-start">{isAr ? 'الوقت (UTC)' : 'Timestamp (UTC)'}</th>
                              <th className="px-3 py-2 text-start">{isAr ? 'النوع' : 'Trigger'}</th>
                              <th className="px-3 py-2 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                              <th className="px-3 py-2 text-start">{isAr ? 'المرفق / الصفوف' : 'Attachment / Rows'}</th>
                              <th className="px-3 py-2 text-start">{isAr ? 'التفاصيل / الخطأ' : 'Details / Error'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sch.recentRuns.map((run) => (
                              <tr key={run.id} className="border-t border-slate-100">
                                <td className="px-3 py-2 font-mono" dir="ltr">
                                  {new Date(run.completedAtUtc).toISOString().replace('T', ' ').slice(0, 19)}
                                </td>
                                <td className="px-3 py-2 font-mono uppercase">{run.triggerType}</td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                      run.status === 'sent'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-red-50 text-red-700'
                                    }`}
                                  >
                                    {run.status}
                                  </span>
                                </td>
                                <td className="px-3 py-2 font-mono" dir="ltr">
                                  {run.attachmentFileName
                                    ? `${run.attachmentFileName} (${run.rowCount} rows)`
                                    : '—'}
                                </td>
                                <td className="px-3 py-2 text-slate-600">
                                  {run.errorMessage ? (
                                    <span className="text-red-600">{run.errorMessage}</span>
                                  ) : (
                                    <span>Sent to {run.recipients}</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
