import { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { Language } from '../../store/useUiStore';
import type { ReportColumnDefinition, ReportDefinition } from '../../types/api';

interface ReportChartCardProps {
  language: Language;
  columns: ReportColumnDefinition[];
  rows: Record<string, unknown>[];
  definition: ReportDefinition | null;
}

type AggFn = 'sum' | 'avg' | 'count' | 'max' | 'min';

export function ReportChartCard({
  language,
  columns,
  rows,
  definition,
}: ReportChartCardProps) {
  const isAr = language === 'ar';

  const numericColumns = useMemo(
    () => columns.filter((c) => c.type === 'currency' || c.type === 'number'),
    [columns]
  );

  const categoryColumns = useMemo(
    () => columns.filter((c) => c.type === 'text' || c.type === 'date'),
    [columns]
  );

  const defaultLabelCol =
    definition?.chart?.labelColumn ||
    definition?.totals?.find((t) => t.groupBy)?.groupBy ||
    categoryColumns[0]?.key ||
    columns[0]?.key ||
    '';

  const defaultValueCol =
    definition?.chart?.valueColumn ||
    definition?.totals?.[0]?.column ||
    numericColumns[0]?.key ||
    '';

  const defaultFn: AggFn =
    (definition?.chart?.function as AggFn | undefined) ||
    (definition?.totals?.[0]?.function as AggFn | undefined) ||
    (numericColumns.length > 0 ? 'sum' : 'count');

  const [selectedLabelCol, setSelectedLabelCol] = useState(defaultLabelCol);
  const [selectedValueCol, setSelectedValueCol] = useState(defaultValueCol);
  const [aggFn, setAggFn] = useState<AggFn>(defaultFn);

  const activeLabelCol = columns.some((c) => c.key === selectedLabelCol)
    ? selectedLabelCol
    : defaultLabelCol;

  const activeValueCol = columns.some((c) => c.key === selectedValueCol)
    ? selectedValueCol
    : defaultValueCol;

  const bars = useMemo(() => {
    if (!activeLabelCol || rows.length === 0) return [];

    const groups = new Map<string, number[]>();
    for (const row of rows) {
      const rawKey = row[activeLabelCol];
      const key =
        rawKey === null || rawKey === undefined || String(rawKey).trim() === ''
          ? '(Empty)'
          : String(rawKey);

      if (!groups.has(key)) {
        groups.set(key, []);
      }

      if (aggFn === 'count') {
        groups.get(key)!.push(1);
      } else if (activeValueCol) {
        const num = Number(row[activeValueCol]);
        if (Number.isFinite(num)) {
          groups.get(key)!.push(num);
        }
      }
    }

    const computed = Array.from(groups.entries()).map(([label, vals]) => {
      let value = 0;
      if (aggFn === 'count') {
        value = vals.length;
      } else if (vals.length > 0) {
        if (aggFn === 'sum') value = vals.reduce((a, b) => a + b, 0);
        else if (aggFn === 'avg') value = vals.reduce((a, b) => a + b, 0) / vals.length;
        else if (aggFn === 'max') value = Math.max(...vals);
        else if (aggFn === 'min') value = Math.min(...vals);
      }
      return { label, value: Number(value.toFixed(2)), count: vals.length };
    });

    return computed.sort((a, b) => b.value - a.value).slice(0, 12);
  }, [activeLabelCol, activeValueCol, aggFn, rows]);

  if (rows.length === 0 || columns.length === 0) {
    return null;
  }

  const maxVal = Math.max(1, ...bars.map((b) => Math.abs(b.value)));
  const totalSum = bars.reduce((s, b) => s + Math.max(0, b.value), 0);

  return (
    <div className="rounded-xl border border-[#DDE3EA] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <BarChart3 className="h-4 w-4 text-[#146C3B]" />
          <span>{isAr ? 'الرسم البياني للتقرير (للصفوف المفلترة)' : 'Report Chart (Filtered Rows)'}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Chart group column"
            value={activeLabelCol}
            onChange={(e) => setSelectedLabelCol(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-slate-50 px-2.5 py-1 font-medium text-slate-800 focus:border-[#146C3B] focus:outline-none"
          >
            {columns.map((c) => (
              <option key={c.key} value={c.key}>
                {isAr ? `تجميع بـ: ${c.label}` : `By: ${c.label}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Chart aggregation function"
            value={aggFn}
            onChange={(e) => setAggFn(e.target.value as AggFn)}
            className="rounded-md border border-[#CBD5E1] bg-slate-50 px-2.5 py-1 font-mono font-semibold text-[#146C3B] uppercase focus:border-[#146C3B] focus:outline-none"
          >
            <option value="sum">SUM</option>
            <option value="avg">AVG</option>
            <option value="count">COUNT</option>
            <option value="max">MAX</option>
            <option value="min">MIN</option>
          </select>

          {aggFn !== 'count' && numericColumns.length > 0 && (
            <select
              aria-label="Chart value column"
              value={activeValueCol}
              onChange={(e) => setSelectedValueCol(e.target.value)}
              className="rounded-md border border-[#CBD5E1] bg-slate-50 px-2.5 py-1 font-medium text-slate-800 focus:border-[#146C3B] focus:outline-none"
            >
              {numericColumns.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-2.5">
        {bars.map((item) => {
          const widthPct = Math.max(3, Math.round((Math.abs(item.value) / maxVal) * 100));
          const sharePct = totalSum > 0 ? ((Math.max(0, item.value) / totalSum) * 100).toFixed(1) : '0.0';
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-slate-800">{item.label}</span>
                <span className="shrink-0 font-mono font-bold text-slate-900" dir="ltr">
                  {item.value.toLocaleString('en-US', { maximumFractionDigits: 2 })}{' '}
                  <span className="text-[11px] font-normal text-slate-400">({sharePct}%)</span>
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#146C3B] to-[#1E8E4E] transition-all duration-300"
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
