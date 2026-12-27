import { useMemo, useRef, useState } from 'react';
import { cx } from './lib/cx';
import { Icon } from './Icon';
import { formatMoney, moneyParts, formatPercent, formatCompact } from './lib/format';
import { seriesColor } from './lib/colors';

/* ---------- Money ---------- */
export interface MoneyProps {
  value: number;
  currency?: string;
  /** 'auto' minus only, 'always' +/−, 'never' absolute */
  sign?: 'auto' | 'always' | 'never';
  /** color positive green / negative red (whole amount: sign, integer, separator, cents and currency symbol) */
  colored?: boolean;
  /** force the tone regardless of the sign (e.g. an expense stored as a positive number shown in red) */
  tone?: 'positive' | 'negative' | 'neutral';
  /** big number with smaller cents (t-amount-hero) */
  hero?: boolean;
  trim?: boolean;
  className?: string;
  style?: React.CSSProperties;
}
export function Money({ value, currency = 'EUR', sign = 'auto', colored, tone: forced, hero, trim, className, style }: MoneyProps) {
  // The tone class sits on the OUTER span: every part (sign, integer, decimal separator, cents, symbol) inherits it. Never color a sub-span only.
  const tone = forced ? (forced === 'neutral' ? '' : `t-${forced}`) : colored ? (value > 0 ? 't-positive' : value < 0 ? 't-negative' : '') : '';
  if (hero) {
    const p = moneyParts(value, currency);
    const sg = p.negative ? '−' : sign === 'always' && value > 0 ? '+' : '';
    return (
      <span className={cx('t-amount-hero ui-money-hero', tone, className)} style={style} aria-label={formatMoney(value, { currency, sign })}>
        <span aria-hidden>{sg}{p.currencyFirst && <span className="ui-money-cur">{p.currency}</span>}{p.main}<span className="ui-money-cents">{p.dec}{p.cents}</span>{!p.currencyFirst && <span className="ui-money-cur">{' '}{p.currency}</span>}</span>
      </span>
    );
  }
  return <span className={cx('tabular', tone, className)} style={style}>{formatMoney(value, { currency, sign, trim })}</span>;
}

/* ---------- Delta ---------- */
export interface DeltaProps {
  value: number;
  /** 'percent' expects ratio (0.12 = 12%) */
  mode?: 'percent' | 'money';
  currency?: string;
  /** increase is bad (e.g. expenses) */
  inverse?: boolean;
  className?: string;
}
export function Delta({ value, mode = 'percent', currency = 'EUR', inverse, className }: DeltaProps) {
  const up = value > 0, flat = Math.abs(value) < 1e-9;
  const good = inverse ? !up : up;
  const txt = mode === 'percent' ? (Math.abs(value) >= 10 ? '>1.000%' : formatPercent(Math.abs(value), 1)) : formatMoney(Math.abs(value), { currency, sign: 'never' });
  return (
    <span className={cx('ui-delta t-footnote tabular', flat ? 't-label-2' : good ? 't-positive' : 't-negative', className)} aria-label={`${flat ? 'invariato' : up ? 'in aumento' : 'in calo'} ${txt}`}>
      {!flat && <Icon name={up ? 'ArrowUpRight' : 'ArrowDownRight'} size={13} strokeWidth={2.5} />}
      <span aria-hidden>{txt}</span>
    </span>
  );
}

const tone = (t: string) => (['accent', 'positive', 'negative', 'warning'].includes(t) ? `var(--${t})` : t);
const finite = (n: number) => (Number.isFinite(n) ? n : 0);

/* ---------- Sparkline ---------- */
export interface SparklineProps { values: number[]; height?: number; tone?: string; fill?: boolean; 'aria-label'?: string; className?: string }
export function Sparkline({ values, height = 32, tone: t = 'accent', fill = true, className, ...a }: SparklineProps) {
  const { line, area } = useMemo(() => buildPath(values, 100, 100, 6), [values]);
  const id = useRef(`sp${Math.random().toString(36).slice(2, 8)}`).current;
  const c = tone(t);
  return (
    <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height={height} role="img" aria-label={a['aria-label'] ?? 'Andamento'}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c} stopOpacity=".28" /><stop offset="1" stopColor={c} stopOpacity="0" /></linearGradient></defs>
      {fill && area && <path d={area} fill={`url(#${id})`} />}
      {line && <path d={line} fill="none" stroke={c} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

function scaleY(values: number[], h: number, pad: number) {
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = hi - lo || 1;
  return (v: number) => (hi === lo ? h / 2 : pad + (1 - (v - lo) / span) * (h - pad * 2));
}
function buildPath(values: number[], w: number, h: number, pad: number) {
  const v = values.map(finite);
  if (v.length === 0) return { line: '', area: '', pts: [] as Array<[number, number]> };
  const y = scaleY(v, h, pad);
  const pts: Array<[number, number]> = v.map((n, i) => [v.length === 1 ? w / 2 : (i / (v.length - 1)) * w, y(n)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('');
  const area = pts.length > 1 ? `${line}L${w} ${h}L0 ${h}Z` : '';
  return { line, area, pts };
}

/* ---------- LineChart with scrub ---------- */
export interface LineChartProps {
  values: number[];
  labels?: string[];
  height?: number;
  tone?: string;
  format?: (v: number) => string;
  /** called while scrubbing (null on release) */
  onScrub?: (index: number | null) => void;
  'aria-label'?: string;
  className?: string;
}
export function LineChart({ values, labels, height = 160, tone: t = 'accent', format = (v) => formatCompact(v), onScrub, className, ...a }: LineChartProps) {
  const [idx, setIdx] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { line, area, pts } = useMemo(() => buildPath(values, 100, 100, 8), [values]);
  const id = useRef(`lc${Math.random().toString(36).slice(2, 8)}`).current;
  const c = tone(t);
  const at = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    const i = Math.round(f * (values.length - 1));
    setIdx(i); onScrub?.(i);
  };
  const end = () => { setIdx(null); onScrub?.(null); };
  const summary = a['aria-label'] ?? (values.length ? `Grafico: da ${format(values[0])} a ${format(values[values.length - 1])}, ${values.length} punti` : 'Grafico vuoto');
  const p = idx != null ? pts[idx] : null;
  return (
    <div className={cx('ui-linechart', className)}>
      <div className="ui-chart-readout t-footnote" aria-live="polite">
        {idx != null && <><span className="t-headline tabular">{format(values[idx])}</span>{labels?.[idx] && <span className="t-label-2"> · {labels[idx]}</span>}</>}
      </div>
      <div ref={ref} className="ui-linechart-area" style={{ height, touchAction: 'pan-y' }} role="img" aria-label={summary}
        onPointerDown={(e) => { if (e.pointerType !== 'mouse') e.currentTarget.setPointerCapture(e.pointerId); at(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch' || e.pointerType === 'mouse') at(e.clientX); }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') end(); }}
        onPointerUp={(e) => { if (e.pointerType !== 'mouse') end(); }} onPointerCancel={end} onLostPointerCapture={end}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" aria-hidden>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c} stopOpacity=".22" /><stop offset="1" stopColor={c} stopOpacity="0" /></linearGradient></defs>
          {area && <path d={area} fill={`url(#${id})`} />}
          {line && <path d={line} fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        </svg>
        {p && <>
          <span className="ui-linechart-cursor" style={{ left: `${p[0]}%` }} />
          <span className="ui-linechart-dot" style={{ left: `${p[0]}%`, top: `${p[1]}%`, background: c }} />
        </>}
      </div>
      {labels && labels.length > 1 && <div className="ui-chart-axis t-caption2 t-label-2"><span>{labels[0]}</span><span>{labels[labels.length - 1]}</span></div>}
    </div>
  );
}

/* ---------- BarChart ---------- */
export interface BarDatum { label: string; value: number; color?: string }
export interface BarChartProps {
  data: BarDatum[];
  height?: number;
  tone?: string;
  format?: (v: number) => string;
  /** highlighted bar (e.g. current month) */
  highlight?: number;
  onSelect?: (i: number | null) => void;
  'aria-label'?: string;
  className?: string;
}
export function BarChart({ data, height = 140, tone: t = 'accent', format = (v) => formatCompact(v), highlight, onSelect, className, ...a }: BarChartProps) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1e-9, ...data.map(d => Math.abs(finite(d.value))));
  const step = data.length > 12 ? Math.ceil(data.length / 6) : 1;
  const active = sel ?? highlight ?? null;
  const summary = a['aria-label'] ?? `Grafico a barre, ${data.length} valori, massimo ${format(max)}`;
  return (
    <div className={cx('ui-barchart', className)}>
      <div className="ui-chart-readout t-footnote" aria-live="polite">
        {sel != null && data[sel] && <><span className="t-headline tabular">{format(data[sel].value)}</span><span className="t-label-2"> · {data[sel].label}</span></>}
      </div>
      <div className="ui-bars" style={{ height }} role="img" aria-label={summary}>
        {data.map((d, i) => (
          <button key={i} type="button" className="ui-bar-col" aria-label={`${d.label}: ${format(d.value)}`}
            onPointerDown={() => { setSel(i); onSelect?.(i); }}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') { setSel(i); onSelect?.(i); } }}
            onPointerUp={(e) => { if (e.pointerType !== 'mouse') { setSel(null); onSelect?.(null); } }}
            onPointerLeave={() => { if (sel === i) { setSel(null); onSelect?.(null); } }}
            onFocus={() => { setSel(i); onSelect?.(i); }}
            onBlur={() => { setSel(null); onSelect?.(null); }}>
            <span className="ui-bar" style={{ height: `${Math.max(2, (Math.abs(finite(d.value)) / max) * 100)}%`, background: d.color ? tone(d.color) : tone(t), opacity: active == null || active === i ? 1 : 0.35 }} />
          </button>
        ))}
      </div>
      <div className="ui-bar-labels t-caption2 t-label-2" aria-hidden>
        {data.map((d, i) => <span key={i} style={{ visibility: i % step === 0 ? 'inherit' : 'hidden' }}>{d.label}</span>)}
      </div>
    </div>
  );
}

/* ---------- Donut / StackedBar ---------- */
export interface Slice { label: string; value: number; color?: string }
const colorOf = (s: Slice, i: number) => s.color ?? seriesColor(i);

function Legend({ slices, total, format, active, onHover }: { slices: Slice[]; total: number; format?: (v: number) => string; active?: number | null; onHover?: (i: number | null) => void }) {
  return (
    <ul className="ui-legend t-footnote">
      {slices.map((s, i) => (
        <li key={i}
          style={{ opacity: active == null || active === i ? 1 : 0.45, transition: 'opacity var(--dur-1)' }}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') onHover?.(i); }}
          onPointerLeave={() => onHover?.(null)}>
          <span className="ui-legend-dot" style={{ background: colorOf(s, i) }} /><span className="t-truncate">{s.label}</span>
          <span className="t-label-2 tabular ui-legend-v">{format ? format(s.value) : formatPercent(total ? s.value / total : 0)}</span>
        </li>
      ))}
    </ul>
  );
}

export interface DonutChartProps {
  slices: Slice[];
  size?: number;
  thickness?: number;
  /** centre content (e.g. total) */
  children?: React.ReactNode;
  legend?: boolean;
  format?: (v: number) => string;
  'aria-label'?: string;
}
export function DonutChart({ slices, size = 168, thickness = 18, children, legend, format, ...a }: DonutChartProps) {
  const [hov, setHov] = useState<number | null>(null);
  const data = slices.filter(s => s.value > 0);
  const total = data.reduce((n, s) => n + s.value, 0);
  const r = (size - thickness) / 2, gap = data.length > 1 ? 1.2 : 0;
  let acc = 0;
  const summary = a['aria-label'] ?? `Ripartizione: ${data.slice(0, 5).map(s => `${s.label} ${formatPercent(total ? s.value / total : 0)}`).join(', ')}`;
  const hovered = hov != null ? data[hov] : null;
  return (
    <div className="ui-donut-wrap">
      <div className="ui-donut" style={{ width: size, height: size }} role="img" aria-label={summary}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fill-3)" strokeWidth={thickness} />
          {data.map((s, i) => {
            const pct = (s.value / total) * 100;
            const on = hov === i;
            const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colorOf(s, i)} strokeWidth={on ? thickness + 3 : thickness} pathLength={100}
              strokeDasharray={`${Math.max(0.1, pct - gap)} ${100 - Math.max(0.1, pct - gap)}`} strokeDashoffset={-acc} transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ opacity: hov == null || on ? 1 : 0.35, transition: 'opacity var(--dur-1), stroke-width var(--dur-1)', cursor: 'pointer', pointerEvents: 'stroke' }}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHov(i); }}
              onPointerLeave={() => setHov(null)} />;
            acc += pct; return el;
          })}
        </svg>
        {(hovered || children) && (
          <div className="ui-donut-c" style={{ pointerEvents: 'none' }}>
            {hovered ? (
              <>
                <span className="t-caption t-label-2 t-truncate" style={{ maxWidth: '100%' }}>{hovered.label}</span>
                <span className="t-headline tabular">{format ? format(hovered.value) : formatPercent(total ? hovered.value / total : 0)}</span>
                {format && <span className="t-caption2 t-label-2 tabular">{formatPercent(total ? hovered.value / total : 0)}</span>}
              </>
            ) : children}
          </div>
        )}
      </div>
      {legend && <Legend slices={data} total={total} format={format} active={hov} onHover={setHov} />}
    </div>
  );
}

export interface StackedBarProps { segments: Slice[]; height?: number; legend?: boolean; format?: (v: number) => string; 'aria-label'?: string }
export function StackedBar({ segments, height = 10, legend, format, ...a }: StackedBarProps) {
  const data = segments.filter(s => s.value > 0);
  const total = data.reduce((n, s) => n + s.value, 0);
  const summary = a['aria-label'] ?? `Composizione: ${data.slice(0, 5).map(s => `${s.label} ${formatPercent(total ? s.value / total : 0)}`).join(', ')}`;
  return (
    <div>
      <div className="ui-stacked" style={{ height, borderRadius: height }} role="img" aria-label={summary}>
        {data.map((s, i) => <span key={i} style={{ flexGrow: s.value, background: colorOf(s, i) }} />)}
      </div>
      {legend && <Legend slices={data} total={total} format={format} />}
    </div>
  );
}

/* ---------- Heatmap ---------- */
export interface HeatmapProps {
  /** column-major (e.g. weeks × 7 days); null = no cell */
  values: Array<number | null>;
  rows?: number;
  titles?: string[];
  tone?: string;
  'aria-label'?: string;
}
export function Heatmap({ values, rows = 7, titles, tone: t = 'accent', ...a }: HeatmapProps) {
  const max = Math.max(1e-9, ...values.map(v => v ?? 0));
  const c = tone(t);
  return (
    <div className="ui-heatmap" style={{ gridTemplateRows: `repeat(${rows}, 1fr)` }} role="img" aria-label={a['aria-label'] ?? `Mappa di calore, ${values.length} giorni`}>
      {values.map((v, i) => v == null ? <span key={i} /> :
        <span key={i} title={titles?.[i]} style={{ background: v <= 0 ? 'var(--fill-3)' : `color-mix(in srgb, ${c} ${Math.round(22 + (v / max) * 78)}%, transparent)` }} />)}
    </div>
  );
}
