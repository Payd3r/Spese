import { cx } from './lib/cx';
import { Icon } from './Icon';

/* ---------- Stack ---------- */
export interface StackProps extends React.HTMLAttributes<HTMLDivElement> {
  dir?: 'v' | 'h';
  /** gap in px */
  gap?: number;
  align?: React.CSSProperties['alignItems'];
  justify?: React.CSSProperties['justifyContent'];
  wrap?: boolean;
}
export function Stack({ dir = 'v', gap = 8, align, justify, wrap, style, className, ...p }: StackProps) {
  return <div className={className} style={{ display: 'flex', flexDirection: dir === 'v' ? 'column' : 'row', gap, alignItems: align, justifyContent: justify, flexWrap: wrap ? 'wrap' : undefined, ...style }} {...p} />;
}

/* ---------- Section / List ---------- */
export interface SectionProps {
  title?: React.ReactNode;
  footer?: React.ReactNode;
  /** trailing element in header (e.g. "Vedi tutti" button) */
  action?: React.ReactNode;
  children: React.ReactNode;
  /** false = no surface container (free content under header) */
  list?: boolean;
  className?: string;
}
/** Grouped inset section: header, rounded list container, footer. */
export function Section({ title, footer, action, children, list = true, className }: SectionProps) {
  return (
    <section className={cx('ui-section', className)}>
      {(title || action) && (
        <div className="ui-section-head">
          <h2 className="t-footnote ui-section-title">{title}</h2>
          {action}
        </div>
      )}
      {list ? <List>{children}</List> : children}
      {footer && <p className="t-footnote t-label-2 ui-section-foot">{footer}</p>}
    </section>
  );
}

export function List({ children, className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div role="list" className={cx('ui-list', className)} {...p}>{children}</div>;
}

export interface RowProps {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** right-aligned value (string or node, e.g. <Money/>) */
  value?: React.ReactNode;
  /** 'chevron' | 'check' | custom node (Switch, ...) */
  accessory?: 'chevron' | 'check' | React.ReactNode;
  onClick?: (e: React.MouseEvent) => void;
  destructive?: boolean;
  disabled?: boolean;
  selected?: boolean;
  /** secondary line clamps to 1 line (default true) */
  className?: string;
  'aria-label'?: string;
  children?: React.ReactNode;
}
/** List row, min-height 44. Interactive when onClick is set (button) with :active highlight. */
export function Row({ leading, title, subtitle, value, accessory, onClick, destructive, disabled, selected, className, children, ...rest }: RowProps) {
  const acc = accessory === 'chevron' ? <Icon name="ChevronRight" size={18} strokeWidth={2.5} className="ui-row-chev" />
    : accessory === 'check' ? <Icon name="Check" size={20} strokeWidth={2.5} className="ui-row-check" />
    : accessory;
  const inner = (
    <>
      {leading && <span className="ui-row-lead">{leading}</span>}
      <span className="ui-row-main">
        <span className={cx('t-body ui-row-title', destructive && 't-negative')}>{title}</span>
        {subtitle && <span className="t-footnote t-label-2 ui-row-sub">{subtitle}</span>}
        {children}
      </span>
      {value != null && <span className="t-body t-label-2 tabular ui-row-value">{value}</span>}
      {acc && <span className="ui-row-acc">{acc}</span>}
    </>
  );
  const cls = cx('ui-row', leading && 'has-lead', onClick && 'is-action', selected && 'is-selected', className);
  if (onClick) return <button type="button" role="listitem" className={cls} onClick={onClick} disabled={disabled} {...rest}>{inner}</button>;
  return <div role="listitem" className={cls} aria-disabled={disabled || undefined} {...rest}>{inner}</div>;
}

/* ---------- Card ---------- */
export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  padded?: boolean;
  glass?: boolean;
  onClick?: React.MouseEventHandler<HTMLElement>;
}
export function Card({ padded = true, glass, onClick, className, children, ...p }: CardProps) {
  const cls = cx('ui-card', padded && 'is-padded', glass && 'glass', onClick && 'is-action pressable', className);
  if (onClick) return <button type="button" className={cls} onClick={onClick} {...(p as object)}>{children}</button>;
  return <div className={cls} {...p}>{children}</div>;
}
