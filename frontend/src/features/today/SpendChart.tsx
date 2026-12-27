import { useMemo, useRef, useState } from 'react';
import { formatMoney } from '@/ui';

export interface SpendChartProps {
  /** cumulative spend, day by day, up to the last known day */
  cur: number[];
  /** cumulative spend of the previous period, full length (dashed) */
  prev?: number[];
  /** total number of x slots (days of the period) */
  slots: number;
  /** label for slot i */
  label: (i: number) => string;
  prevName?: string;
  currency: string;
  height?: number;
}

const PAD_T = 10, PAD_B = 2;

/** Cumulative spending chart: accent area/line for the current period, dashed grey for the previous one, scrubbable. */
export function SpendChart({ cur, prev, slots, label, prevName = 'Mese scorso', currency, height = 132 }: SpendChartProps) {
  const [idx, setIdx] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const id = useRef(`sc${Math.random().toString(36).slice(2, 8)}`).current;
  const n = Math.max(2, slots);
  const g = useMemo(() => {
    const max = Math.max(1, ...cur, ...(prev ?? []));
    const x = (i: number) => (i / (n - 1)) * 100;
    const y = (v: number) => PAD_T + (1 - v / max) * (100 - PAD_T - PAD_B);
    const path = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join('');
    const line = path(cur);
    const area = cur.length > 1 ? `${line}L${x(cur.length - 1).toFixed(2)} 100L0 100Z` : '';
    return { x, y, line, area, prevLine: prev && prev.length > 1 ? path(prev) : '' };
  }, [cur, prev, n]);

  const last = cur.length - 1;
  const at = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    setIdx(Math.min(last, Math.round(f * (n - 1))));
  };
  const i = idx ?? last;
  const pv = prev && prev.length ? prev[Math.min(i, prev.length - 1)] : null;
  const px = g.x(i), py = g.y(cur[i] ?? 0);
  const fmt = (v: number) => formatMoney(v, { currency, trim: true });

  return (
    <div className="td-chart">
      <div className="td-chart-read t-caption" aria-live="polite">
        {idx != null ? (
          <>
            <span className="t-label-2">{label(i)}</span>
            <span className="tabular"><b className="td-chart-val">{fmt(cur[i] ?? 0)}</b>{pv != null && <span className="t-label-2"> · {prevName.toLowerCase()} {fmt(pv)}</span>}</span>
          </>
        ) : (
          <>
            <span className="td-legend"><i className="td-key" />{label(last)}</span>
            {g.prevLine && <span className="td-legend t-label-2"><i className="td-key is-prev" />{prevName}</span>}
          </>
        )}
      </div>
      <div ref={ref} className="ui-linechart-area td-chart-area" style={{ height, touchAction: 'pan-y' }} role="img"
        aria-label={`Spesa cumulata: ${fmt(cur[last] ?? 0)} al giorno ${last + 1}${pv != null ? `, ${prevName.toLowerCase()} ${fmt(prev![Math.min(last, prev!.length - 1)])}` : ''}`}
        onPointerDown={(e) => { if (e.pointerType !== 'mouse') e.currentTarget.setPointerCapture(e.pointerId); at(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch' || e.pointerType === 'mouse') at(e.clientX); }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setIdx(null); }}
        onPointerUp={(e) => { if (e.pointerType !== 'mouse') setIdx(null); }} onPointerCancel={() => setIdx(null)} onLostPointerCapture={() => setIdx(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" aria-hidden>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity=".24" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient></defs>
          <line x1="0" x2="100" y1="99.5" y2="99.5" stroke="var(--separator)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {g.prevLine && <path d={g.prevLine} fill="none" stroke="var(--label-3)" strokeWidth="1.5" strokeDasharray="4 4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
          {g.area && <path d={g.area} fill={`url(#${id})`} />}
          {g.line && <path d={g.line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        </svg>
        {idx != null && <span className="ui-linechart-cursor" style={{ left: `${px}%` }} />}
        <span className="ui-linechart-dot" style={{ left: `${px}%`, top: `${py}%`, background: 'var(--accent)' }} />
      </div>
      <div className="ui-chart-axis t-caption2 t-label-2"><span>{label(0)}</span><span>{label(n - 1)}</span></div>
    </div>
  );
}
