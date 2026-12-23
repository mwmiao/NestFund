'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '@/i18n/client';
import { formatMoney } from '@/lib/format';
import { seriesStats, topSlices } from '@/lib/chart-summary';

export interface Series {
  key: string;
  name: string;
  color: string;
}

type Row = Record<string, string | number>;

const AXIS = { stroke: 'rgb(var(--chart-muted))', fontSize: 12, tickLine: false, axisLine: false } as const;
const GRID = <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--chart-muted))" strokeOpacity={0.2} vertical={false} />;

// The swatch carries the series colour; the text stays in the ink colour so it keeps its contrast on every palette.
const legendLabel = (value: string) => <span style={{ color: 'rgb(var(--ink))' }}>{value}</span>;

function useMoney() {
  const { locale } = useI18n();
  return {
    full: (v: number) => formatMoney(v, locale),
    compact: (v: number) =>
      new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1, style: 'currency', currency: 'EUR' }).format(v),
  };
}

const tooltipStyle = {
  // Theme-aware: follows the light/dark design tokens.
  contentStyle: { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 'var(--radius-card)', fontSize: 12, color: 'rgb(var(--ink))', boxShadow: '0 10px 30px -10px rgb(16 24 40 / 0.25)' },
  itemStyle: { color: 'rgb(var(--ink))' },
  labelStyle: { color: 'rgb(var(--subtle))', marginBottom: 4 },
};


// Animations are off: with React 19 Recharts 2 can leave shapes unrendered, and instant charts feel snappier.

/** Empty or all-zero series render a calm placeholder instead of a broken, axis-only chart. */
function hasValues(data: Row[], keys: string[]) {
  return data.some((row) => keys.some((k) => typeof row[k] === 'number' && Number.isFinite(row[k] as number) && row[k] !== 0));
}

function ChartEmpty({ height }: { height: number }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center rounded-control border border-dashed border-line text-sm text-subtle" style={{ height }}>
      {t('common.noDataYet')}
    </div>
  );
}

const MAX_TABLE_ROWS = 36;

/** Names the chart for assistive technology (role="img"); the SVG itself is not navigable. */
function ChartFrame({ label, summary, children }: { label: string; summary: string; children: React.ReactNode }) {
  return (
    <div role="img" aria-label={summary ? `${label}. ${summary}` : label}>
      {children}
    </div>
  );
}

/** Exact values under a collapsed disclosure, for keyboard and screen-reader users. */
function DataTable({ data, xKey, series, format }: { data: Row[]; xKey: string; series: Series[]; format: (v: number) => string }) {
  const { t } = useI18n();
  const rows = data.slice(-MAX_TABLE_ROWS);
  return (
    <details className="mt-2 text-sm">
      <summary className="link inline-flex cursor-pointer select-none">{t('charts.showTable')}</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full text-left text-xs tabular-nums">
          <thead>
            <tr className="muted">
              <th scope="col" className="pb-1 pr-3 font-medium">{t('charts.period')}</th>
              {series.map((s) => (
                <th key={s.key} scope="col" className="pb-1 pr-3 text-right font-medium">{s.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="table-row">
                <th scope="row" className="py-1 pr-3 font-normal">{String(row[xKey])}</th>
                {series.map((s) => (
                  <td key={s.key} className="py-1 pr-3 text-right">{typeof row[s.key] === 'number' ? format(row[s.key] as number) : '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {data.length > rows.length && <p className="muted mt-1 text-xs">{t('charts.tableCapped', { n: rows.length, total: data.length })}</p>}
      </div>
    </details>
  );
}

/**
 * What the series charts (bars, lines, areas) share: the empty state, an accessible name with a one-sentence summary per series
 * (start, end, lowest, highest), the chart itself, and the exact values in a collapsed table.
 */
function ChartShell({ label, data, xKey, series, height, children }: { label: string; data: Row[]; xKey: string; series: Series[]; height: number; children: React.ReactElement }) {
  const { t } = useI18n();
  const m = useMoney();
  if (!hasValues(data, series.map((s) => s.key))) return <ChartEmpty height={height} />;
  const summary = seriesStats(data, xKey, series)
    .map((s) => t('charts.summary', { name: s.name, first: m.full(s.first.value), from: s.first.x, last: m.full(s.last.value), to: s.last.x, min: m.full(s.min.value), max: m.full(s.max.value) }))
    .join(' ');
  return (
    <>
      <ChartFrame label={label} summary={summary}>
        <ResponsiveContainer width="100%" height={height}>
          {children}
        </ResponsiveContainer>
      </ChartFrame>
      <DataTable data={data} xKey={xKey} series={series} format={m.full} />
    </>
  );
}

export function DonutChart({ data, label, height = 220 }: { data: { name: string; value: number; color: string }[]; label: string; height?: number }) {
  const m = useMoney();
  const { t } = useI18n();
  if (!data.some((d) => d.value > 0)) return <ChartEmpty height={height} />;
  const summary = t('charts.donutSummary', { items: topSlices(data).map((d) => `${d.name} ${m.full(d.value)}`).join(', ') });
  return (
    <ChartFrame label={label} summary={summary}>
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" isAnimationActive={false} innerRadius="58%" outerRadius="90%" paddingAngle={2} stroke="none">
            {data.map((d) => (
              <Cell key={d.name} fill={d.color} />
            ))}
          </Pie>
          <Tooltip {...tooltipStyle} formatter={(v: number) => m.full(v)} />
        </PieChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export function BarsChart({
  data,
  xKey,
  series,
  label,
  stacked = false,
  height = 260,
}: {
  data: Row[];
  xKey: string;
  series: Series[];
  label: string;
  stacked?: boolean;
  height?: number;
}) {
  const m = useMoney();
  return (
    <ChartShell label={label} data={data} xKey={xKey} series={series} height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        {GRID}
        <XAxis dataKey={xKey} {...AXIS} interval="preserveStartEnd" />
        <YAxis {...AXIS} width={56} tickFormatter={m.compact} />
        <Tooltip {...tooltipStyle} formatter={(v: number) => m.full(v)} cursor={{ fill: 'rgb(var(--chart-muted))', fillOpacity: 0.1 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} formatter={legendLabel} />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            isAnimationActive={false}
            dataKey={s.key}
            name={s.name}
            fill={s.color}
            stackId={stacked ? 'a' : undefined}
            radius={stacked ? (i === series.length - 1 ? [4, 4, 0, 0] : 0) : [4, 4, 0, 0]}
            maxBarSize={36}
          />
        ))}
      </BarChart>
    </ChartShell>
  );
}

/**
 * Y domain for value-over-time lines: anchored at 0 so growth is not exaggerated, unless the values hover so close together
 * (under 15% spread) that a zero baseline would flatten them; then a rounded range around the data. Ends are rounded to a
 * "nice" step so the ticks read 0 / 5 mil / 10 mil / 15 mil instead of 7,5 mil / 9,3 mil.
 */
function niceDomain(data: Row[], keys: string[]): [number, number] | ['auto', 'auto'] {
  const values = data.flatMap((r) => keys.map((k) => r[k])).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (values.length === 0) return ['auto', 'auto'];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min < 0 || max <= 0) return ['auto', 'auto'];
  const niceStep = (span: number) => {
    const raw = span / 4;
    const pow = 10 ** Math.floor(Math.log10(raw));
    const n = raw / pow;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
  };
  if ((max - min) / max >= 0.15) {
    const step = niceStep(max);
    return [0, Math.ceil(max / step) * step];
  }
  const step = niceStep(Math.max(max - min, max * 0.02));
  return [Math.floor(min / step) * step, Math.ceil(max / step) * step];
}

export function LinesChart({ data, xKey, series, label, height = 260 }: { data: Row[]; xKey: string; series: Series[]; label: string; height?: number }) {
  const m = useMoney();
  return (
    <ChartShell label={label} data={data} xKey={xKey} series={series} height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        {GRID}
        <XAxis dataKey={xKey} {...AXIS} interval="preserveStartEnd" minTickGap={24} />
        {/* Zero baseline unless the values are within ~15% of each other (see niceDomain). */}
        <YAxis {...AXIS} width={60} tickFormatter={m.compact} domain={niceDomain(data, series.map((x) => x.key))} />
        <Tooltip {...tooltipStyle} formatter={(v: number) => m.full(v)} />
        <Legend wrapperStyle={{ fontSize: 12 }} formatter={legendLabel} />
        {series.map((s) => (
          <Line key={s.key} isAnimationActive={false} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={data.length < 16} />
        ))}
      </LineChart>
    </ChartShell>
  );
}

export function GrowthChart({ data, xKey, series, label, height = 280 }: { data: Row[]; xKey: string; series: Series[]; label: string; height?: number }) {
  const m = useMoney();
  return (
    <ChartShell label={label} data={data} xKey={xKey} series={series} height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        {GRID}
        <XAxis dataKey={xKey} {...AXIS} interval="preserveStartEnd" minTickGap={24} />
        <YAxis {...AXIS} width={60} tickFormatter={m.compact} />
        <Tooltip {...tooltipStyle} formatter={(v: number) => m.full(v)} />
        <Legend wrapperStyle={{ fontSize: 12 }} formatter={legendLabel} />
        {series.map((s) => (
          <Area key={s.key} isAnimationActive={false} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} fill={`url(#g-${s.key})`} />
        ))}
      </AreaChart>
    </ChartShell>
  );
}
