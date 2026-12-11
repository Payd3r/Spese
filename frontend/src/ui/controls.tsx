import { useRef } from 'react';
import { cx } from './lib/cx';
import { Icon, CategoryIcon, type IconProps } from './Icon';
import { Spinner } from './feedback';
import { categoryColor } from './lib/colors';

/* ---------- Button ---------- */
export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: 'primary' | 'tinted' | 'plain' | 'destructive' | 'gray';
  size?: 'large' | 'medium' | 'small';
  loading?: boolean;
  fullWidth?: boolean;
  leading?: React.ReactNode;
  children: React.ReactNode;
}
export function Button({ variant = 'primary', size = 'large', loading, fullWidth, leading, children, className, disabled, type = 'button', ...p }: ButtonProps) {
  return (
    <button type={type} className={cx('ui-btn pressable', `v-${variant}`, `s-${size}`, fullWidth && 'is-full', loading && 'is-loading', className)}
      disabled={disabled || loading} aria-busy={loading || undefined} {...p}>
      {loading && <Spinner size={size === 'small' ? 14 : 18} className="ui-btn-spin" />}
      <span className="ui-btn-label">{leading}{children}</span>
    </button>
  );
}

/* ---------- IconButton (glass circle) ---------- */
export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconProps['name'] | React.ReactNode;
  /** required accessible name */
  label: string;
  variant?: 'glass' | 'plain' | 'tinted' | 'filled';
  size?: number;
  badge?: number | boolean;
}
export function IconButton({ icon, label, variant = 'glass', size = 44, badge, className, type = 'button', style, ...p }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} className={cx('ui-iconbtn pressable', `v-${variant}`, variant === 'glass' && 'glass', className)} style={{ width: size, height: size, ...style }} {...p}>
      {typeof icon === 'string' ? <Icon name={icon} size={22} /> : icon}
      {badge ? <span className="ui-iconbtn-badge">{typeof badge === 'number' ? badge : ''}</span> : null}
    </button>
  );
}

/* ---------- Segmented ---------- */
export interface SegmentedProps<T extends string | number> {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: React.ReactNode; 'aria-label'?: string }>;
  'aria-label'?: string;
  className?: string;
  disabled?: boolean;
}
export function Segmented<T extends string | number>({ value, onChange, options, className, disabled, ...rest }: SegmentedProps<T>) {
  const idx = Math.max(0, options.findIndex(o => o.value === value));
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = options[(idx + d + options.length) % options.length];
    onChange(n.value);
    requestAnimationFrame(() => ref.current?.querySelectorAll<HTMLElement>('[role=radio]')[(idx + d + options.length) % options.length]?.focus());
  };
  return (
    <div ref={ref} role="radiogroup" className={cx('ui-seg', className)} style={{ ['--n' as string]: options.length, ['--i' as string]: idx }} onKeyDown={onKey} aria-label={rest['aria-label']}>
      <span className="ui-seg-thumb" aria-hidden />
      {options.map((o, i) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={i === idx} aria-label={o['aria-label']} tabIndex={i === idx ? 0 : -1}
          disabled={disabled} className={cx('ui-seg-item t-footnote', i === idx && 'is-on')} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/* ---------- Switch ---------- */
export interface SwitchProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  id?: string;
}
export function Switch({ checked, onChange, disabled, ...a }: SwitchProps) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} className={cx('ui-switch', checked && 'is-on')} onClick={(e) => { e.stopPropagation(); onChange(!checked); }} {...a}>
      <span className="ui-switch-knob" />
    </button>
  );
}

/* ---------- Stepper ---------- */
export interface StepperProps { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label?: string; disabled?: boolean }
export function Stepper({ value, onChange, min = -Infinity, max = Infinity, step = 1, label, disabled }: StepperProps) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 1e6) / 1e6)));
  return (
    <div role="group" aria-label={label} className="ui-stepper">
      <button type="button" aria-label={label ? `Diminuisci ${label}` : 'Diminuisci'} disabled={disabled || value <= min} onClick={() => set(value - step)}><Icon name="Minus" size={18} strokeWidth={2.25} /></button>
      <span className="ui-stepper-sep" aria-hidden />
      <button type="button" aria-label={label ? `Aumenta ${label}` : 'Aumenta'} disabled={disabled || value >= max} onClick={() => set(value + step)}><Icon name="Plus" size={18} strokeWidth={2.25} /></button>
    </div>
  );
}

/* ---------- Slider ---------- */
export interface SliderProps { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label: string; disabled?: boolean; valueText?: string }
export function Slider({ value, onChange, min = 0, max = 100, step = 1, label, disabled, valueText }: SliderProps) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return <input type="range" className="ui-slider" min={min} max={max} step={step} value={value} disabled={disabled} aria-label={label} aria-valuetext={valueText}
    style={{ ['--pct' as string]: `${pct}%` }} onChange={(e) => onChange(Number(e.target.value))} />;
}

/* ---------- Chip / Pill ---------- */
export interface ChipProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  selected?: boolean;
  leading?: React.ReactNode;
  onRemove?: () => void;
  children: React.ReactNode;
}
export function Chip({ selected, leading, onRemove, children, className, type = 'button', ...p }: ChipProps) {
  return (
    <span className={cx('ui-chip-wrap', onRemove && 'has-remove')}>
      <button type={type} aria-pressed={selected} className={cx('ui-chip t-subhead pressable', selected && 'is-on', className)} {...p}>{leading}{children}</button>
      {onRemove && <button type="button" className="ui-chip-x" aria-label="Rimuovi" onClick={onRemove}><Icon name="X" size={12} strokeWidth={3} /></button>}
    </span>
  );
}
export const Pill = Chip;

/* ---------- Badge ---------- */
export interface BadgeProps { children?: React.ReactNode; tone?: 'neutral' | 'accent' | 'positive' | 'negative' | 'warning'; dot?: boolean; className?: string }
export function Badge({ children, tone = 'neutral', dot, className }: BadgeProps) {
  if (dot) return <span className={cx('ui-badge-dot', `tone-${tone}`, className)} role="img" aria-label={typeof children === 'string' ? children : 'nuovo'} />;
  return <span className={cx('ui-badge t-caption', `tone-${tone}`, className)}>{children}</span>;
}

/* ---------- IconTile / Avatar ---------- */
export interface IconTileProps {
  /** IconName ("Wallet"), DB icon ("lucide:Wallet" / emoji) or a node */
  icon: string | React.ReactNode;
  /** category token ("blue", "gradient-blue", "#ef4444"), or any CSS color */
  color?: string | null;
  seed?: string | number;
  size?: number;
  /** solid colored square (default) or soft tinted */
  soft?: boolean;
  circle?: boolean;
}
export function IconTile({ icon, color, seed, size = 29, soft, circle }: IconTileProps) {
  const col = color && /^(var|rgb|hsl)\(/.test(color) ? color : categoryColor(color, seed);
  const gl = Math.round(size * 0.58);
  return (
    <span className={cx('ui-tile', soft && 'is-soft')} aria-hidden style={{ width: size, height: size, borderRadius: circle ? '50%' : Math.round(size * 0.24), ['--tile' as string]: col }}>
      {typeof icon === 'string' ? <CategoryIcon icon={icon.includes(':') || /^[ -\u{1FFFF}]/u.test(icon) ? icon : `lucide:${icon}`} size={gl} /> : icon}
    </span>
  );
}
export function Avatar({ name, size = 40, color, src }: { name: string; size?: number; color?: string; src?: string | null }) {
  if (src) return <img src={src} alt="" width={size} height={size} draggable={false} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flex: 'none', display: 'block' }} />;
  const ini = name.trim().split(/\s+/).slice(0, 2).map(s => s[0]?.toUpperCase()).join('');
  return <IconTile icon={<span style={{ fontSize: size * 0.4, fontWeight: 600 }}>{ini}</span>} color={color} seed={name} size={size} circle />;
}

/* ---------- ProgressBar / Ring ---------- */
export interface ProgressBarProps {
  value: number;
  tone?: 'accent' | 'positive' | 'negative' | 'warning' | string;
  /** track height in px (default 6); radius is always full */
  height?: number;
  /** optional caption row ABOVE the track: label left, valueLabel right (baseline aligned, 6px gap to the track) */
  label?: React.ReactNode;
  valueLabel?: React.ReactNode;
  'aria-label'?: string;
  className?: string;
}
const toneVar = (t: string) => (['accent', 'positive', 'negative', 'warning'].includes(t) ? `var(--${t})` : t);
export function ProgressBar({ value, tone = 'accent', height = 6, label, valueLabel, className, ...a }: ProgressBarProps) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const bar = (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={a['aria-label'] ?? (typeof label === 'string' ? label : undefined)}
      className={cx('ui-progress', !label && !valueLabel && className)} style={{ height, borderRadius: height }}>
      <span style={{ width: `${v * 100}%`, minWidth: v > 0 ? height : 0, background: toneVar(tone) }} />
    </div>
  );
  if (!label && !valueLabel) return bar;
  return (
    <div className={cx('ui-progress-field', className)}>
      <div className="ui-progress-head t-footnote"><span className="t-label-2 t-truncate">{label}</span>{valueLabel != null && <span className="tabular ui-progress-val">{valueLabel}</span>}</div>
      {bar}
    </div>
  );
}

export interface RingProps { value: number; size?: number; stroke?: number; tone?: ProgressBarProps['tone']; children?: React.ReactNode; 'aria-label'?: string }
export function Ring({ value, size = 56, stroke = 6, tone = 'accent', children, ...a }: RingProps) {
  const v = Math.max(0, Math.min(1, value || 0));
  const r = (size - stroke) / 2;
  return (
    <div className="ui-ring" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={a['aria-label']} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fill-3)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={toneVar(tone)} strokeWidth={stroke} strokeLinecap="round" pathLength={100}
          strokeDasharray={`${v * 100} 100`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray var(--dur-3) var(--ease-out)' }} />
      </svg>
      {children && <div className="ui-ring-c">{children}</div>}
    </div>
  );
}
