import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  CalendarClock,
  Check,
  Copy,
  Database,
  Download,
  FileJson,
  Filter,
  FolderOpen,
  Layers,
  Loader2,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { reportsApi } from '../../api/client';
import { useUiStore } from '../../store/useUiStore';
import type {
  DataSourceSchema,
  ParameterOptionItem,
  ReportColumnDefinition,
  ReportColumnType,
  ReportDefinition,
  ReportExecutionResult,
  ReportFilterSpec,
  ReportRepeat,
  ReportScheduleItem,
  ReportSortSpec,
  SavedReportItem,
  ValidationFieldError,
} from '../../types/api';
import { ReportChartCard } from './ReportChartCard';
import { SchedulesPanel } from './SchedulesPanel';

type SubTab = 'builder' | 'library' | 'schedules';

function getOperatorsForType(colType: ReportColumnType): { value: string; labelEn: string; labelAr: string }[] {
  if (colType === 'number' || colType === 'currency') {
    return [
      { value: 'equals', labelEn: 'equals (=)', labelAr: 'يساوي (=)' },
      { value: 'greater_than', labelEn: 'greater than (>)', labelAr: 'أكبر من (>)' },
      { value: 'less_than', labelEn: 'less than (<)', labelAr: 'أصغر من (<)' },
      { value: 'between', labelEn: 'between', labelAr: 'بين قيمتين' },
    ];
  }
  if (colType === 'date') {
    return [
      { value: 'before', labelEn: 'before', labelAr: 'قبل تاريخ' },
      { value: 'after', labelEn: 'after', labelAr: 'بعد تاريخ' },
      { value: 'between', labelEn: 'between', labelAr: 'بين تاريخين' },
      { value: 'equals', labelEn: 'equals', labelAr: 'يساوي' },
    ];
  }
  return [
    { value: 'contains', labelEn: 'contains', labelAr: 'يحتوي على' },
    { value: 'equals', labelEn: 'equals', labelAr: 'يطابق' },
    { value: 'starts_with', labelEn: 'starts with', labelAr: 'يبدأ بـ' },
  ];
}

function formatCell(value: unknown, type: ReportColumnType): string {
  if (value === null || value === undefined) return '—';
  if (type === 'currency') {
    const num = Number(value);
    if (Number.isFinite(num)) {
      return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
  }
  if (type === 'number') {
    const num = Number(value);
    if (Number.isFinite(num)) {
      return num.toLocaleString('en-US', { maximumFractionDigits: 2 });
    }
  }
  if (type === 'date') {
    const s = String(value);
    return s.length >= 10 ? s.slice(0, 10) : s;
  }
  return String(value);
}

export function ReportingAutomationPage() {
  const language = useUiStore((s) => s.language);
  const isAr = language === 'ar';

  const [subTab, setSubTab] = useState<SubTab>('builder');

  const [dataSources, setDataSources] = useState<DataSourceSchema[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>('cars_db');
  const [promptText, setPromptText] = useState<string>('');
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawJsonInput, setRawJsonInput] = useState<string>('');
  const [validatedDef, setValidatedDef] = useState<ReportDefinition | null>(null);
  const [paramOptions, setParamOptions] = useState<Record<string, ParameterOptionItem[]>>({});
  const [validationErrors, setValidationErrors] = useState<ValidationFieldError[]>([]);
  const [aiErrorPrompt, setAiErrorPrompt] = useState<string | null>(null);
  const [copiedAiError, setCopiedAiError] = useState(false);

  const [paramValues, setParamValues] = useState<Record<string, unknown>>({});
  const [activeFilters, setActiveFilters] = useState<ReportFilterSpec[]>([]);
  const [activeSort, setActiveSort] = useState<ReportSortSpec[]>([]);
  const [groupByCol, setGroupByCol] = useState<string>('');
  const [includeAiSummary, setIncludeAiSummary] = useState<boolean>(false);

  const [filterCol, setFilterCol] = useState<string>('');
  const [filterOp, setFilterOp] = useState<string>('contains');
  const [filterVal1, setFilterVal1] = useState<string>('');
  const [filterVal2, setFilterVal2] = useState<string>('');

  const [executionResult, setExecutionResult] = useState<ReportExecutionResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [savedReports, setSavedReports] = useState<SavedReportItem[]>([]);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameText, setRenameText] = useState('');

  const [schedules, setSchedules] = useState<ReportScheduleItem[]>([]);
  const [scheduleDraft, setScheduleDraft] = useState<{
    savedReportId?: number | null;
    rawDefinition?: string;
    recipients?: string;
    subject?: string;
    runAt?: string;
    timeZone?: string;
    repeat?: ReportRepeat;
    outputFormat?: 'pdf' | 'excel' | 'csv';
    includeAiSummary?: boolean;
  } | null>(null);

  const loadLibrary = async () => {
    const list = await reportsApi.getLibrary();
    setSavedReports(list);
    return list;
  };

  const loadSchedules = async () => {
    const list = await reportsApi.getSchedules();
    setSchedules(list);
  };

  useEffect(() => {
    void (async () => {
      try {
        const [sources, lib, sch] = await Promise.all([
          reportsApi.getDataSources(),
          reportsApi.getLibrary(),
          reportsApi.getSchedules(),
        ]);
        setDataSources(sources);
        if (sources.length > 0) {
          setSelectedSource(sources[0].name);
        }
        setSavedReports(lib);
        setSchedules(sch);

        if (lib.length > 0 && !rawJsonInput) {
          setRawJsonInput(lib[0].definitionJson);
        }
      } catch (err) {
        setRuntimeError(err instanceof Error ? err.message : 'Failed to initialize reporting engine.');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedSource) return;
    reportsApi
      .getPromptTemplate(selectedSource)
      .then((res) => setPromptText(res.promptTemplate))
      .catch(() => setPromptText(''));
  }, [selectedSource]);

  const currentSourceSchema = useMemo(
    () => dataSources.find((s) => s.name === selectedSource) ?? null,
    [dataSources, selectedSource]
  );

  const copyPromptTemplate = async () => {
    if (!promptText) return;
    await navigator.clipboard.writeText(promptText);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const copyAiCorrection = async () => {
    if (!aiErrorPrompt) return;
    await navigator.clipboard.writeText(aiErrorPrompt);
    setCopiedAiError(true);
    setTimeout(() => setCopiedAiError(false), 1800);
  };

  const buildInitialParamsFromDef = (def: ReportDefinition): Record<string, unknown> => {
    const next: Record<string, unknown> = {};
    for (const p of def.parameters ?? []) {
      if (p.default !== undefined && p.default !== null) {
        next[p.name] = p.default;
      } else if (p.type === 'multiselect') {
        next[p.name] = 'all';
      } else {
        next[p.name] = '';
      }
    }
    return next;
  };

  const executeWithState = async (
    rawDef: string,
    params: Record<string, unknown>,
    filters: ReportFilterSpec[],
    sort: ReportSortSpec[],
    groupBy: string,
    aiSum: boolean
  ) => {
    setIsRunning(true);
    setRuntimeError(null);
    try {
      const res = await reportsApi.execute({
        rawDefinition: rawDef,
        parameterValues: params,
        filters,
        sort,
        groupBy: groupBy || null,
        includeAiSummary: aiSum,
      });
      setExecutionResult(res);
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setRuntimeError(apiMsg || (err instanceof Error ? err.message : 'Execution failed.'));
    } finally {
      setIsRunning(false);
    }
  };

  const handleValidateAndRun = async (customRaw?: string) => {
    const targetRaw = customRaw ?? rawJsonInput;
    setRuntimeError(null);
    setSaveNotice(null);
    setIsRunning(true);

    try {
      const val = await reportsApi.validate(targetRaw);
      if (!val.isValid || !val.normalizedDefinition) {
        setValidatedDef(val.normalizedDefinition);
        setValidationErrors(val.errors);
        setAiErrorPrompt(val.aiCorrectionPrompt);
        setExecutionResult(null);
        setIsRunning(false);
        return;
      }

      setValidationErrors([]);
      setAiErrorPrompt(null);
      setValidatedDef(val.normalizedDefinition);
      setParamOptions(val.parameterOptions ?? {});
      if (val.normalizedJson) {
        setRawJsonInput(val.normalizedJson);
      }

      const def = val.normalizedDefinition;
      const initParams = buildInitialParamsFromDef(def);
      const initFilters = def.filters ?? [];
      const initSort = def.sort ?? [];
      const initGroupBy = def.totals?.find((t) => t.groupBy)?.groupBy ?? '';
      const initAi = Boolean(def.output?.aiSummary);

      setParamValues(initParams);
      setActiveFilters(initFilters);
      setActiveSort(initSort);
      setGroupByCol(initGroupBy);
      setIncludeAiSummary(initAi);

      if (def.columns.length > 0) {
        const firstCol = def.columns[0];
        setFilterCol(firstCol.key);
        setFilterOp(getOperatorsForType(firstCol.type)[0].value);
      }

      await executeWithState(
        val.normalizedJson ?? targetRaw,
        initParams,
        initFilters,
        initSort,
        initGroupBy,
        initAi
      );
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setRuntimeError(apiMsg || (err instanceof Error ? err.message : 'Validation failed.'));
      setIsRunning(false);
    }
  };

  const handleJsonFileUpload = async (file: File) => {
    const text = await file.text();
    setRawJsonInput(text);
    await handleValidateAndRun(text);
  };

  const handleAddFilter = async () => {
    if (!validatedDef || !filterCol || !filterVal1.trim()) return;
    if (filterOp === 'between' && !filterVal2.trim()) return;

    const newFilter: ReportFilterSpec =
      filterOp === 'between'
        ? { column: filterCol, operator: filterOp, value: filterVal1.trim(), valueTo: filterVal2.trim() }
        : { column: filterCol, operator: filterOp, value: filterVal1.trim() };

    const nextFilters = [...activeFilters, newFilter];
    setActiveFilters(nextFilters);
    setFilterVal1('');
    setFilterVal2('');

    await executeWithState(rawJsonInput, paramValues, nextFilters, activeSort, groupByCol, includeAiSummary);
  };

  const handleRemoveFilter = async (index: number) => {
    const nextFilters = activeFilters.filter((_, idx) => idx !== index);
    setActiveFilters(nextFilters);
    await executeWithState(rawJsonInput, paramValues, nextFilters, activeSort, groupByCol, includeAiSummary);
  };

  const handleClearAllFilters = async () => {
    setActiveFilters([]);
    await executeWithState(rawJsonInput, paramValues, [], activeSort, groupByCol, includeAiSummary);
  };

  const handleColumnSort = async (colKey: string) => {
    const current = activeSort[0];
    const nextDir: 'asc' | 'desc' =
      current?.column === colKey && current.direction === 'asc' ? 'desc' : 'asc';
    const nextSort: ReportSortSpec[] = [{ column: colKey, direction: nextDir }];
    setActiveSort(nextSort);
    await executeWithState(rawJsonInput, paramValues, activeFilters, nextSort, groupByCol, includeAiSummary);
  };

  const handleGroupByChange = async (nextGroupCol: string) => {
    setGroupByCol(nextGroupCol);
    await executeWithState(rawJsonInput, paramValues, activeFilters, activeSort, nextGroupCol, includeAiSummary);
  };

  const handleAiSummaryToggle = async (checked: boolean) => {
    setIncludeAiSummary(checked);
    await executeWithState(rawJsonInput, paramValues, activeFilters, activeSort, groupByCol, checked);
  };

  const handleExport = async (format: 'csv' | 'excel' | 'pdf') => {
    setIsExporting(format);
    setRuntimeError(null);
    try {
      await reportsApi.exportFile({
        rawDefinition: rawJsonInput,
        parameterValues: paramValues,
        filters: activeFilters,
        sort: activeSort,
        groupBy: groupByCol || null,
        includeAiSummary,
        format,
      });
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setRuntimeError(apiMsg || (err instanceof Error ? err.message : 'Export failed.'));
    } finally {
      setIsExporting(null);
    }
  };

  const handleSaveToLibrary = async () => {
    setRuntimeError(null);
    setSaveNotice(null);
    try {
      const saved = await reportsApi.saveToLibrary(rawJsonInput);
      await loadLibrary();
      setSaveNotice(
        isAr ? `تم حفظ "${saved.name}" في مكتبة التقارير.` : `Saved "${saved.name}" to Report Library.`
      );
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setRuntimeError(apiMsg || (err instanceof Error ? err.message : 'Could not save report.'));
    }
  };

  const openScheduleForCurrent = (savedItem?: SavedReportItem) => {
    let parsedDef: ReportDefinition | null = validatedDef;
    const rawTarget = savedItem ? savedItem.definitionJson : rawJsonInput;
    if (savedItem) {
      try {
        parsedDef = JSON.parse(savedItem.definitionJson) as ReportDefinition;
      } catch {
        parsedDef = null;
      }
    }

    const fmt = parsedDef?.output?.format;
    setScheduleDraft({
      savedReportId: savedItem?.id ?? null,
      rawDefinition: rawTarget,
      recipients: parsedDef?.schedule?.recipients?.join(', ') || 'manager@example.com',
      subject:
        parsedDef?.schedule?.subject ||
        (parsedDef?.name ? `Scheduled Report: ${parsedDef.name}` : 'Scheduled Report'),
      runAt: parsedDef?.schedule?.runAt ? parsedDef.schedule.runAt.slice(0, 16) : undefined,
      timeZone: parsedDef?.schedule?.timeZone || 'Africa/Cairo',
      repeat: parsedDef?.schedule?.repeat || 'weekly',
      outputFormat: fmt === 'pdf' || fmt === 'excel' || fmt === 'csv' ? fmt : 'pdf',
      includeAiSummary: Boolean(parsedDef?.output?.aiSummary ?? includeAiSummary),
    });
    setSubTab('schedules');
  };

  const selectedFilterColDef: ReportColumnDefinition | undefined =
    validatedDef?.columns.find((c) => c.key === filterCol) ?? validatedDef?.columns[0];

  const groupedRowBuckets = useMemo(() => {
    if (!executionResult || !groupByCol) return null;
    const map = new Map<string, Record<string, unknown>[]>();
    for (const row of executionResult.rows) {
      const key = String(row[groupByCol] ?? '(Empty)');
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(row);
    }
    return Array.from(map.entries());
  }, [executionResult, groupByCol]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDE3EA] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('builder')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition sm:text-sm ${
              subTab === 'builder'
                ? 'bg-[#146C3B] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <FileJson className="h-4 w-4" />
            <span>{isAr ? 'بناء وتشغيل التقارير' : 'Report Builder & Runner'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('library')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition sm:text-sm ${
              subTab === 'library'
                ? 'bg-[#146C3B] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <FolderOpen className="h-4 w-4" />
            <span>
              {isAr ? 'مكتبة التقارير' : 'Report Library'} ({savedReports.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('schedules')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition sm:text-sm ${
              subTab === 'schedules'
                ? 'bg-[#146C3B] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <CalendarClock className="h-4 w-4" />
            <span>
              {isAr ? 'الجدولة والإيميلات' : 'Schedules & Email'} ({schedules.length})
            </span>
          </button>
        </div>
      </div>

      {subTab === 'builder' && (
        <div className="space-y-5">
          {/* 1. Data Source Schema & AI Prompt Template */}
          <div className="space-y-3 rounded-xl border border-[#DDE3EA] bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Database className="h-4 w-4 text-[#146C3B]" />
                <span>
                  {isAr
                    ? '١. مصدر البيانات وقالب الذكاء الاصطناعي (Prompt Template)'
                    : '1. Data Source & AI Prompt Template'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Data source selector"
                  value={selectedSource}
                  onChange={(e) => setSelectedSource(e.target.value)}
                  className="rounded-lg border border-[#CBD5E1] bg-slate-50 px-3 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-[#146C3B] focus:outline-none"
                >
                  {dataSources.map((ds) => (
                    <option key={ds.name} value={ds.name}>
                      {ds.name} ({ds.type})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => void copyPromptTemplate()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#146C3B] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0E522C]"
                >
                  {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>
                    {copiedPrompt
                      ? isAr
                        ? 'تم نسخ القالب!'
                        : 'Prompt Copied!'
                      : isAr
                      ? 'نسخ قالب البرومبت للـ AI'
                      : 'Copy Prompt Template for AI'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowPromptPreview((v) => !v)}
                  className="rounded-lg border border-[#DDE3EA] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {showPromptPreview
                    ? isAr
                      ? 'إخفاء القالب'
                      : 'Hide Template'
                    : isAr
                    ? 'معاينة القالب والـ Schema'
                    : 'View Prompt & Schema'}
                </button>
              </div>
            </div>

            {currentSourceSchema && (
              <div className="flex flex-wrap gap-2 pt-1">
                {currentSourceSchema.tables.map((tbl) => (
                  <div
                    key={tbl.tableName}
                    className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs"
                    dir="ltr"
                  >
                    <span className="font-mono font-bold text-[#146C3B]">{tbl.tableName}</span>:{' '}
                    <span className="font-mono text-slate-600">
                      {tbl.columns.map((c) => c.name).join(', ')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {showPromptPreview && promptText && (
              <pre
                dir="ltr"
                className="max-h-60 overflow-auto rounded-lg bg-slate-900 p-3.5 font-mono text-xs text-slate-100 whitespace-pre-wrap"
              >
                {promptText}
              </pre>
            )}
          </div>

          {/* 2. Import / Paste Report Definition JSON */}
          <div className="space-y-3 rounded-xl border border-[#DDE3EA] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <FileJson className="h-4 w-4 text-[#146C3B]" />
                <span>
                  {isAr
                    ? '٢. استيراد أو لصق تعريف التقرير (Report Definition JSON)'
                    : '2. Import or Paste Report Definition (.json)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {savedReports.length > 0 && (
                  <select
                    aria-label="Quick load saved report"
                    defaultValue=""
                    onChange={(e) => {
                      const found = savedReports.find((r) => String(r.id) === e.target.value);
                      if (found) {
                        setRawJsonInput(found.definitionJson);
                        void handleValidateAndRun(found.definitionJson);
                      }
                      e.target.value = '';
                    }}
                    className="rounded-lg border border-[#CBD5E1] bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="">
                      {isAr ? 'تحميل سريع من المكتبة...' : 'Quick load saved report...'}
                    </option>
                    {savedReports.map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.name} ({r.dataSource})
                      </option>
                    ))}
                  </select>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleJsonFileUpload(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{isAr ? 'رفع ملف .json' : 'Import .json'}</span>
                </button>
              </div>
            </div>

            <textarea
              dir="ltr"
              rows={8}
              value={rawJsonInput}
              onChange={(e) => setRawJsonInput(e.target.value)}
              placeholder='Paste the AI Report Definition JSON here (markdown ```json fences are tolerated)...'
              className="w-full rounded-lg border border-[#CBD5E1] bg-slate-50/50 p-3 font-mono text-xs text-slate-900 focus:border-[#146C3B] focus:bg-white focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isRunning || !rawJsonInput.trim()}
                  onClick={() => void handleValidateAndRun()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#146C3B] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0E522C] disabled:opacity-50"
                >
                  {isRunning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  <span>{isAr ? 'تحقق وشغّل التقرير' : 'Validate & Run Report'}</span>
                </button>

                <button
                  type="button"
                  disabled={!rawJsonInput.trim()}
                  onClick={() => void handleSaveToLibrary()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#146C3B] bg-white px-3.5 py-2 text-xs font-semibold text-[#146C3B] hover:bg-[#F1F8F4] disabled:opacity-45"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  <span>{isAr ? 'حفظ في المكتبة' : 'Save to Library'}</span>
                </button>

                <button
                  type="button"
                  disabled={!rawJsonInput.trim()}
                  onClick={() => openScheduleForCurrent()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
                >
                  <CalendarClock className="h-3.5 w-3.5 text-[#146C3B]" />
                  <span>{isAr ? 'جدولة إرسال بالإيميل' : 'Schedule Email'}</span>
                </button>
              </div>

              {saveNotice && (
                <span className="text-xs font-semibold text-emerald-700">{saveNotice}</span>
              )}
            </div>

            {validationErrors.length > 0 && (
              <div className="space-y-2.5 rounded-xl border border-red-200 bg-red-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-red-800">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      {isAr
                        ? `فشل التحقق من التعريف (${validationErrors.length} خطأ)`
                        : `Definition Validation Failed (${validationErrors.length} error(s))`}
                    </span>
                  </div>

                  {aiErrorPrompt && (
                    <button
                      type="button"
                      onClick={() => void copyAiCorrection()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
                    >
                      {copiedAiError ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {copiedAiError
                          ? isAr
                            ? 'تم النسخ للـ AI!'
                            : 'Copied for AI!'
                          : 'Copy error for AI'}
                      </span>
                    </button>
                  )}
                </div>

                <ul className="space-y-1 text-xs text-red-800" dir="ltr">
                  {validationErrors.map((err, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="rounded bg-red-200/80 px-1.5 py-0.5 font-mono text-[11px] font-bold text-red-950">
                        {err.field}
                      </span>
                      <span>{err.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {runtimeError && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{runtimeError}</span>
              </div>
            )}
          </div>

          {/* 3. Dynamic Parameters, Filters, Grouping & Export Bar */}
          {validatedDef && (
            <div className="space-y-4 rounded-xl border border-[#DDE3EA] bg-white p-5">
              {/* Dynamic Parameter Inputs */}
              {validatedDef.parameters && validatedDef.parameters.length > 0 && (
                <div className="space-y-3 border-b border-slate-100 pb-4">
                  <div className="text-xs font-bold text-slate-700">
                    {isAr ? 'مدخلات التقرير (Parameters)' : 'Report Parameters'}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    {validatedDef.parameters.map((param) => {
                      const opts = paramOptions[param.name] ?? [];
                      const currentVal = paramValues[param.name];

                      if (param.type === 'multiselect') {
                        const isAll =
                          currentVal === 'all' ||
                          !currentVal ||
                          (Array.isArray(currentVal) && currentVal.length === 0);
                        const selectedArr = Array.isArray(currentVal)
                          ? currentVal.map(String)
                          : [];

                        return (
                          <div key={param.name} className="sm:col-span-6">
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              {param.label} {param.required && <span className="text-red-500">*</span>}
                            </label>
                            <div className="flex flex-wrap gap-1.5 rounded-lg border border-[#CBD5E1] bg-slate-50/60 p-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setParamValues((prev) => ({ ...prev, [param.name]: 'all' }))
                                }
                                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                                  isAll
                                    ? 'bg-[#146C3B] text-white'
                                    : 'bg-white text-slate-700 border border-slate-200'
                                }`}
                              >
                                {isAr ? 'الكل (All)' : 'All'}
                              </button>
                              {opts.map((opt) => {
                                const active = !isAll && selectedArr.includes(opt.value);
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                      const next = active
                                        ? selectedArr.filter((v) => v !== opt.value)
                                        : [...selectedArr, opt.value];
                                      setParamValues((prev) => ({
                                        ...prev,
                                        [param.name]: next.length === 0 ? 'all' : next,
                                      }));
                                    }}
                                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                                      active
                                        ? 'bg-[#146C3B] text-white'
                                        : 'bg-white text-slate-700 border border-slate-200 hover:border-[#146C3B]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }

                      if (param.type === 'select') {
                        return (
                          <div key={param.name} className="sm:col-span-4">
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              {param.label}
                            </label>
                            <select
                              value={String(currentVal ?? '')}
                              onChange={(e) =>
                                setParamValues((prev) => ({ ...prev, [param.name]: e.target.value }))
                              }
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-slate-900"
                            >
                              <option value="">--</option>
                              {opts.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      }

                      return (
                        <div key={param.name} className="sm:col-span-4">
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            {param.label} {param.required && <span className="text-red-500">*</span>}
                          </label>
                          <input
                            type={
                              param.type === 'number'
                                ? 'number'
                                : param.type === 'date'
                                ? 'date'
                                : 'text'
                            }
                            value={String(currentVal ?? '')}
                            onChange={(e) =>
                              setParamValues((prev) => ({
                                ...prev,
                                [param.name]:
                                  param.type === 'number' && e.target.value !== ''
                                    ? Number(e.target.value)
                                    : e.target.value,
                              }))
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#146C3B] focus:outline-none"
                          />
                        </div>
                      );
                    })}

                    <div className="flex items-end sm:col-span-3">
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() =>
                          void executeWithState(
                            rawJsonInput,
                            paramValues,
                            activeFilters,
                            activeSort,
                            groupByCol,
                            includeAiSummary
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#146C3B] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0E522C] disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isAr ? 'تحديث النتائج' : 'Apply Parameters'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Dynamic Column Filter Builder */}
              <div className="space-y-2.5 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Filter className="h-3.5 w-3.5 text-[#146C3B]" />
                  <span>{isAr ? 'فلترة النتائج ديناميكياً' : 'Dynamic Result Filters'}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter column"
                    value={selectedFilterColDef?.key ?? ''}
                    onChange={(e) => {
                      const nextKey = e.target.value;
                      setFilterCol(nextKey);
                      const colObj = validatedDef.columns.find((c) => c.key === nextKey);
                      if (colObj) {
                        setFilterOp(getOperatorsForType(colObj.type)[0].value);
                      }
                    }}
                    className="rounded-lg border border-[#CBD5E1] bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    {validatedDef.columns.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label} ({c.type})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter operator"
                    value={filterOp}
                    onChange={(e) => setFilterOp(e.target.value)}
                    className="rounded-lg border border-[#CBD5E1] bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
                  >
                    {getOperatorsForType(selectedFilterColDef?.type ?? 'text').map((op) => (
                      <option key={op.value} value={op.value}>
                        {isAr ? op.labelAr : op.labelEn}
                      </option>
                    ))}
                  </select>

                  <input
                    type={
                      selectedFilterColDef?.type === 'date'
                        ? 'date'
                        : selectedFilterColDef?.type === 'number' ||
                          selectedFilterColDef?.type === 'currency'
                        ? 'number'
                        : 'text'
                    }
                    step="any"
                    value={filterVal1}
                    onChange={(e) => setFilterVal1(e.target.value)}
                    placeholder={isAr ? 'القيمة...' : 'Value...'}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#146C3B] focus:outline-none"
                  />

                  {filterOp === 'between' && (
                    <input
                      type={selectedFilterColDef?.type === 'date' ? 'date' : 'number'}
                      step="any"
                      value={filterVal2}
                      onChange={(e) => setFilterVal2(e.target.value)}
                      placeholder={isAr ? 'إلى...' : 'To...'}
                      className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#146C3B] focus:outline-none"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => void handleAddFilter()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#146C3B] bg-[#F1F8F4] px-3 py-1.5 text-xs font-semibold text-[#146C3B] hover:bg-[#146C3B] hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إضافة فلتر' : 'Add Filter'}</span>
                  </button>

                  {activeFilters.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleClearAllFilters()}
                      className="text-xs font-semibold text-red-600 hover:underline"
                    >
                      {isAr ? 'مسح كل الفلاتر' : 'Clear all filters'}
                    </button>
                  )}
                </div>

                {activeFilters.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeFilters.map((f, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#146C3B]/30 bg-[#F1F8F4] px-3 py-1 text-xs font-medium text-slate-800"
                        dir="ltr"
                      >
                        <span>
                          <strong>{f.column}</strong> {f.operator.replace('_', ' ')}{' '}
                          {Array.isArray(f.value)
                            ? f.value.join(' .. ')
                            : f.valueTo !== undefined && f.valueTo !== null
                            ? `${String(f.value)} .. ${String(f.valueTo)}`
                            : String(f.value ?? '')}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleRemoveFilter(idx)}
                          className="rounded-full p-0.5 text-slate-500 hover:bg-red-100 hover:text-red-700"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Grouping, AI Summary & Export Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div className="flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-[#146C3B]" />
                    <span className="font-semibold text-slate-700">
                      {isAr ? 'تجميع حسب (Group By):' : 'Group By:'}
                    </span>
                    <select
                      value={groupByCol}
                      onChange={(e) => void handleGroupByChange(e.target.value)}
                      className="rounded-lg border border-[#CBD5E1] bg-slate-50 px-2.5 py-1 font-medium text-slate-800"
                    >
                      <option value="">{isAr ? 'بدون تجميع' : 'None'}</option>
                      {validatedDef.columns.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={includeAiSummary}
                      onChange={(e) => void handleAiSummaryToggle(e.target.checked)}
                      className="rounded border-slate-300 text-[#146C3B] focus:ring-[#146C3B]"
                    />
                    <Sparkles className="h-3.5 w-3.5 text-[#EA8A1A]" />
                    <span>{isAr ? 'توليد ملخص ذكي (AI Summary)' : 'AI Summary'}</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(['csv', 'excel', 'pdf'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      disabled={isExporting !== null || !executionResult}
                      onClick={() => void handleExport(fmt)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-slate-50 px-3 py-1.5 font-mono text-xs font-bold uppercase text-slate-800 transition hover:border-[#146C3B] hover:bg-[#146C3B] hover:text-white disabled:opacity-45"
                    >
                      {isExporting === fmt ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>{fmt === 'excel' ? 'Excel' : fmt.toUpperCase()}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. Report Execution Output */}
          {executionResult && (
            <div className="space-y-4">
              {/* Metadata Banner */}
              <div className="rounded-xl border border-[#DDE3EA] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-extrabold text-slate-900">
                      {executionResult.reportName}
                    </h3>
                    <p className="mt-0.5 font-mono text-xs text-slate-500" dir="ltr">
                      Source: {executionResult.dataSource} • Generated:{' '}
                      {new Date(executionResult.generatedAtUtc)
                        .toISOString()
                        .replace('T', ' ')
                        .slice(0, 19)}{' '}
                      UTC
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#F1F8F4] px-3 py-1.5 text-xs font-bold text-[#146C3B]">
                    {isAr
                      ? `${executionResult.filteredRowCount} صف مطابق (من إجمالي ${executionResult.totalQueryRows})`
                      : `${executionResult.filteredRowCount} filtered row(s) (of ${executionResult.totalQueryRows})`}
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-4 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                  <div>
                    <span className="font-bold">{isAr ? 'الباراميترات:' : 'Parameters:'}</span>{' '}
                    <span className="font-mono" dir="ltr">
                      {Object.keys(executionResult.appliedParameters).length === 0
                        ? 'None'
                        : Object.entries(executionResult.appliedParameters)
                            .map(([k, v]) => `${k}=${v}`)
                            .join(', ')}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold">{isAr ? 'الفلاتر:' : 'Filters:'}</span>{' '}
                    <span className="font-mono" dir="ltr">
                      {executionResult.appliedFilters.length === 0
                        ? 'None'
                        : executionResult.appliedFilters.join('; ')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Optional AI Summary Card */}
              {executionResult.aiSummary && (
                <div className="rounded-xl border border-[#146C3B]/40 bg-[#F1F8F4] p-4">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#146C3B]">
                      <Sparkles className="h-4 w-4 text-[#EA8A1A]" />
                      <span>{isAr ? 'ملخص التحليل الذكي' : 'Executive Summary'}</span>
                    </span>
                    <span className="rounded-full bg-[#146C3B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      {executionResult.aiSummaryProvider ?? 'AI-generated'}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800" dir="auto">
                    {executionResult.aiSummary}
                  </p>
                </div>
              )}

              {/* Totals Summary Cards */}
              {executionResult.totals.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {executionResult.totals.map((tot, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#DDE3EA] bg-white p-4"
                    >
                      <div className="font-mono text-xs font-bold uppercase text-slate-500">
                        {tot.function} — {tot.columnLabel}
                      </div>
                      <div className="mt-1 font-mono text-xl font-extrabold text-[#146C3B]" dir="ltr">
                        {tot.value !== null && tot.value !== undefined
                          ? tot.value.toLocaleString('en-US', { maximumFractionDigits: 2 })
                          : '—'}
                      </div>
                      {tot.groups && tot.groups.length > 0 && (
                        <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-xs">
                          {tot.groups.slice(0, 5).map((g) => (
                            <div key={g.groupKey} className="flex items-center justify-between">
                              <span className="truncate text-slate-600">
                                {g.groupKey} ({g.count})
                              </span>
                              <span className="font-mono font-semibold text-slate-900" dir="ltr">
                                {g.value?.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Bonus Chart */}
              <ReportChartCard
                language={language}
                columns={executionResult.columns}
                rows={executionResult.rows}
                definition={validatedDef}
              />

              {/* Report Data Table (Grouped or Flat) */}
              <div className="overflow-hidden rounded-xl border border-[#DDE3EA] bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-start text-sm">
                    <thead className="bg-slate-100/90 text-xs font-bold text-slate-700">
                      <tr>
                        {executionResult.columns.map((col) => {
                          const sorted = activeSort.find((s) => s.column === col.key);
                          return (
                            <th key={col.key} className="px-4 py-3 text-start">
                              <button
                                type="button"
                                onClick={() => void handleColumnSort(col.key)}
                                className="inline-flex items-center gap-1 hover:text-[#146C3B]"
                              >
                                <span>{col.label}</span>
                                {sorted?.direction === 'asc' && <ArrowUp className="h-3.5 w-3.5 text-[#146C3B]" />}
                                {sorted?.direction === 'desc' && (
                                  <ArrowDown className="h-3.5 w-3.5 text-[#146C3B]" />
                                )}
                              </button>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {executionResult.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={executionResult.columns.length}
                            className="px-4 py-8 text-center text-sm text-slate-500"
                          >
                            {isAr
                              ? 'لا توجد صفوف مطابقة للفلاتر الحالية.'
                              : 'No rows match the current parameters and filters.'}
                          </td>
                        </tr>
                      ) : groupedRowBuckets ? (
                        groupedRowBuckets.map(([groupKey, groupRows]) => (
                          <Fragment key={`grp-${groupKey}`}>
                            <tr className="bg-[#F1F8F4]">
                              <td
                                colSpan={executionResult.columns.length}
                                className="px-4 py-2 text-xs font-extrabold text-[#146C3B]"
                              >
                                {groupByCol}: {groupKey} ({groupRows.length})
                              </td>
                            </tr>
                            {groupRows.map((row, rIdx) => (
                              <tr
                                key={`${groupKey}-${rIdx}`}
                                className="border-t border-slate-100 hover:bg-slate-50/70"
                              >
                                {executionResult.columns.map((col) => (
                                  <td
                                    key={col.key}
                                    className={`px-4 py-2.5 ${
                                      col.type === 'currency' || col.type === 'number'
                                        ? 'font-mono font-semibold text-slate-900'
                                        : 'text-slate-800'
                                    }`}
                                    dir={col.type === 'text' ? 'auto' : 'ltr'}
                                  >
                                    {formatCell(row[col.key], col.type)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </Fragment>
                        ))
                      ) : (
                        executionResult.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className="border-t border-slate-100 hover:bg-slate-50/70"
                          >
                            {executionResult.columns.map((col) => (
                              <td
                                key={col.key}
                                className={`px-4 py-2.5 ${
                                  col.type === 'currency' || col.type === 'number'
                                    ? 'font-mono font-semibold text-slate-900'
                                    : 'text-slate-800'
                                }`}
                                dir={col.type === 'text' ? 'auto' : 'ltr'}
                              >
                                {formatCell(row[col.key], col.type)}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: Saved Report Library */}
      {subTab === 'library' && (
        <div className="space-y-3">
          {savedReports.length === 0 ? (
            <div className="rounded-xl border border-[#DDE3EA] bg-white p-8 text-center text-sm text-slate-500">
              {isAr ? 'مكتبة التقارير فارغة حالياً.' : 'No saved reports in the library yet.'}
            </div>
          ) : (
            savedReports.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#DDE3EA] bg-white p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  {renamingId === item.id ? (
                    <div className="flex max-w-md items-center gap-2">
                      <input
                        type="text"
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        className="flex-1 rounded-md border border-[#146C3B] px-2.5 py-1 text-sm font-bold"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (renameText.trim().length >= 2) {
                            await reportsApi.renameInLibrary(item.id, renameText.trim());
                            setRenamingId(null);
                            await loadLibrary();
                          }
                        }}
                        className="rounded-md bg-[#146C3B] px-3 py-1 text-xs font-semibold text-white"
                      >
                        {isAr ? 'حفظ' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        className="text-xs text-slate-500"
                      >
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <h4 className="truncate text-sm font-bold text-slate-900">{item.name}</h4>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#146C3B]">
                          {item.dataSource}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400" dir="ltr">
                        Updated: {new Date(item.updatedAtUtc).toISOString().slice(0, 16).replace('T', ' ')} UTC
                      </p>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRawJsonInput(item.definitionJson);
                      setSubTab('builder');
                      void handleValidateAndRun(item.definitionJson);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#146C3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0E522C]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تشغيل' : 'Rerun'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openScheduleForCurrent(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#146C3B] bg-[#F1F8F4] px-2.5 py-1.5 text-xs font-semibold text-[#146C3B] hover:bg-[#146C3B] hover:text-white"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>{isAr ? 'جدولة' : 'Schedule'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(item.id);
                      setRenameText(item.name);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تسمية' : 'Rename'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await reportsApi.duplicateInLibrary(item.id);
                      await loadLibrary();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{isAr ? 'نسخ' : 'Duplicate'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await reportsApi.deleteFromLibrary(item.id);
                      await loadLibrary();
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Sub-tab 3: Schedules & Run History */}
      {subTab === 'schedules' && (
        <SchedulesPanel
          language={language}
          schedules={schedules}
          savedReports={savedReports}
          activeRawDefinition={rawJsonInput}
          activeParameterValues={paramValues}
          activeFilters={activeFilters}
          activeSort={activeSort}
          activeIncludeAiSummary={includeAiSummary}
          initialScheduleDraft={scheduleDraft}
          onClearDraft={() => setScheduleDraft(null)}
          onRefreshSchedules={loadSchedules}
        />
      )}
    </div>
  );
}
