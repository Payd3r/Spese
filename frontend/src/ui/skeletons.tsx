import { Skeleton } from './feedback';
import { cx } from './lib/cx';

/**
 * Reusable page skeletons. Each one reuses the REAL component's CSS classes/metrics (ui-row, ui-list, ui-section, ui-card, line-heights)
 * so swapping skeleton -> content causes no layout shift. Text bars sit in a line box with the real line-height.
 */

/** A text bar centered in a line box of the real line-height (t-body 22, t-footnote 18, t-subhead 20, t-title 28...). */
function Line({ lh, w, h, r = 6, style }: { lh: number; w: number | string; h?: number; r?: number; style?: React.CSSProperties }) {
  return <span aria-hidden style={{ display: 'flex', alignItems: 'center', height: lh, ...style }}><Skeleton width={w} height={h ?? Math.round(lh * 0.62)} radius={r} /></span>;
}

export interface SkeletonRowProps {
  /** leading tile (29px, radius 7 like IconTile) */
  leading?: boolean | 'circle';
  /** second line (t-footnote) */
  subtitle?: boolean;
  /** right value */
  value?: boolean;
  /** title width, % or px (vary between rows for a natural look) */
  titleWidth?: number | string;
  className?: string;
}
/** Same box as <Row>: min-height 44, padding 10/16, lead 29, title 22 + sub 18 line boxes. */
export function SkeletonRow({ leading = true, subtitle = true, value = true, titleWidth = '52%', className }: SkeletonRowProps) {
  return (
    <div className={cx('ui-row', leading && 'has-lead', className)} aria-hidden>
      {leading && <span className="ui-row-lead"><Skeleton width={29} height={29} radius={leading === 'circle' ? 15 : 7} /></span>}
      <span className="ui-row-main">
        <Line lh={22} w={titleWidth} h={13} />
        {subtitle && <Line lh={18} w="34%" h={10} />}
      </span>
      {value && <Skeleton width={58} height={13} radius={6} />}
    </div>
  );
}

const TITLE_W = ['54%', '40%', '62%', '47%', '58%', '36%'];
export interface SkeletonListProps extends Omit<SkeletonRowProps, 'titleWidth' | 'className'> { count?: number; className?: string }
/** Grouped list container (ui-list) with N rows. */
export function SkeletonList({ count = 4, className, ...row }: SkeletonListProps) {
  return (
    <div className={cx('ui-list', className)} aria-busy="true" aria-label="Caricamento">
      {Array.from({ length: count }, (_, i) => <SkeletonRow key={i} titleWidth={TITLE_W[i % TITLE_W.length]} {...row} />)}
    </div>
  );
}

export interface SkeletonSectionProps extends SkeletonListProps { /** header title bar (ui-section-head, 22px) */ title?: boolean; action?: boolean }
/** <Section> with header + list: same margins as the real one. */
export function SkeletonSection({ title = true, action, className, ...list }: SkeletonSectionProps) {
  return (
    <section className={cx('ui-section', className)} aria-hidden>
      {(title || action) && (
        <div className="ui-section-head">
          <Line lh={18} w={96} h={10} />
          {action && <Line lh={18} w={52} h={10} />}
        </div>
      )}
      <SkeletonList {...list} />
    </section>
  );
}

export interface SkeletonCardProps {
  /** text lines inside (default 3); the first is a title, the last is shorter */
  lines?: number;
  /** force a fixed height (px) instead of content height */
  height?: number;
  /** content slot (e.g. a SkeletonChart) rendered after the lines */
  children?: React.ReactNode;
  className?: string;
}
/** Same box as <Card> (radius 20, padding 16). */
export function SkeletonCard({ lines = 3, height, children, className }: SkeletonCardProps) {
  return (
    <div className={cx('ui-card is-padded', className)} style={height ? { height } : undefined} aria-hidden>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {Array.from({ length: lines }, (_, i) => (
          i === 0 ? <Line key={i} lh={22} w="46%" h={14} /> : <Line key={i} lh={20} w={i === lines - 1 ? '62%' : '88%'} h={11} />
        ))}
      </div>
      {children}
    </div>
  );
}

export interface SkeletonChartProps {
  kind?: 'line' | 'bar' | 'donut';
  /** plot height (LineChart default 160, BarChart 140, DonutChart size 168) */
  height?: number;
  /** x axis / labels row under the plot */
  axis?: boolean;
  /** legend rows (donut) */
  legend?: number;
  className?: string;
}
const BAR_H = [42, 64, 50, 78, 58, 90, 70, 52, 84, 62, 74, 48];
/** Chart placeholder with the same box as LineChart (22 readout + plot + axis), BarChart or DonutChart. */
export function SkeletonChart({ kind = 'line', height, axis = true, legend = 0, className }: SkeletonChartProps) {
  if (kind === 'donut') {
    const size = height ?? 168;
    return (
      <div className={cx('ui-donut-wrap', className)} aria-hidden>
        <span className="ui-donut" style={{ width: size, height: size, display: 'grid', placeItems: 'center' }}>
          <Skeleton circle height={size} style={{ WebkitMask: 'radial-gradient(circle, transparent 56%, #000 57%)', mask: 'radial-gradient(circle, transparent 56%, #000 57%)' }} />
        </span>
        {legend > 0 && (
          <ul className="ui-legend t-footnote" style={{ gap: 8 }}>
            {Array.from({ length: legend }, (_, i) => <li key={i} style={{ height: 18 }}><Skeleton circle height={10} /><Skeleton width={`${46 - i * 6}%`} height={10} /><Skeleton width={44} height={10} style={{ marginLeft: 'auto' }} /></li>)}
          </ul>
        )}
      </div>
    );
  }
  const h = height ?? (kind === 'bar' ? 140 : 160);
  return (
    <div className={cx('ui-linechart', className)} aria-hidden>
      {kind === 'line' && <div className="ui-chart-readout" />}
      <div style={{ position: 'relative', height: h, width: '100%' }}>
        {kind === 'bar' ? (
          <div className="ui-bars" style={{ height: '100%' }}>
            {BAR_H.map((p, i) => <span key={i} className="ui-bar-col"><Skeleton height={`${p}%`} radius="4px 4px 1.5px 1.5px" /></span>)}
          </div>
        ) : (
          <>
            <Skeleton height="100%" radius={14} style={{ opacity: 0.55 }} />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }} aria-hidden>
              <path d="M0 72 C12 64 18 40 30 46 S48 78 60 56 S80 24 100 34" fill="none" stroke="var(--fill-2)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          </>
        )}
      </div>
      {axis && (
        <div className="ui-chart-axis" style={{ height: 16, alignItems: 'center' }}>
          <Skeleton width={34} height={9} /><Skeleton width={34} height={9} /><Skeleton width={34} height={9} />
        </div>
      )}
    </div>
  );
}

export interface SkeletonHeroProps {
  /** caption line above the amount (t-subhead) */
  label?: boolean;
  /** delta / caption line under the amount */
  caption?: boolean;
  /** amount alignment */
  align?: 'start' | 'center';
  className?: string;
}
/** Same box as the hero block: optional 20px label, 52px t-amount-hero line, 18px caption. */
export function SkeletonHero({ label = true, caption = true, align = 'start', className }: SkeletonHeroProps) {
  const a = align === 'center' ? 'center' : 'flex-start';
  return (
    <div className={className} style={{ display: 'flex', flexDirection: 'column', alignItems: a, gap: 2 }} aria-hidden aria-busy="true">
      {label && <Line lh={20} w={112} h={11} />}
      <Line lh={52} w={208} h={38} r={12} />
      {caption && <Line lh={18} w={132} h={10} />}
    </div>
  );
}

/** @deprecated use SkeletonList (kept for existing imports). */
export function SkeletonRows({ count = 4, leading = true }: { count?: number; leading?: boolean }) {
  return <SkeletonList count={count} leading={leading} />;
}

