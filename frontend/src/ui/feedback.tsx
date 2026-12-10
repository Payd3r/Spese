import { Icon } from './Icon';
import { cx } from './lib/cx';
import type { IconName } from './icons';

export function Spinner({ size = 20, className, label }: { size?: number; className?: string; label?: string }) {
  return (
    <svg className={cx('ui-spinner', className)} width={size} height={size} viewBox="0 0 24 24" fill="none" role={label ? 'status' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export interface SkeletonProps { width?: number | string; height?: number | string; radius?: number | string; circle?: boolean; className?: string; style?: React.CSSProperties }
/**
 * Shimmer placeholder. Sober: a flat --fill-3 block with a soft highlight sweeping over it (transform only, GPU).
 * Honors prefers-reduced-motion (static block). For page-level layouts use SkeletonRow/Card/Chart/List/Hero/Section (skeletons.tsx).
 */
export function Skeleton({ width = '100%', height = 16, radius = 8, circle, className, style }: SkeletonProps) {
  return <span aria-hidden className={cx('ui-skeleton', className)} style={{ width: circle ? height : width, height, borderRadius: circle ? '50%' : radius, ...style }} />;
}
export interface EmptyStateProps { icon?: IconName; title: string; message?: string; action?: React.ReactNode; className?: string }
export function EmptyState({ icon = 'Inbox', title, message, action, className }: EmptyStateProps) {
  return (
    <div className={cx('ui-empty', className)}>
      <Icon name={icon} size={48} strokeWidth={1.4} className="ui-empty-icon" />
      <h3 className="t-title3">{title}</h3>
      {message && <p className="t-subhead t-label-2">{message}</p>}
      {action && <div className="ui-empty-action">{action}</div>}
    </div>
  );
}

export function InlineError({ children, id, className }: { children: React.ReactNode; id?: string; className?: string }) {
  return <p id={id} role="alert" className={cx('ui-inline-error t-footnote', className)}>{children}</p>;
}

export interface BannerProps {
  tone?: 'info' | 'warning' | 'negative' | 'positive';
  title: string;
  message?: string;
  icon?: IconName;
  action?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}
const BANNER_ICON: Record<string, IconName> = { info: 'Info', warning: 'AlertTriangle', negative: 'AlertCircle', positive: 'CheckCircle2' };
export function Banner({ tone = 'info', title, message, icon, action, onDismiss, className }: BannerProps) {
  return (
    <div role={tone === 'negative' || tone === 'warning' ? 'alert' : 'status'} className={cx('ui-banner', `tone-${tone}`, className)}>
      <Icon name={icon ?? BANNER_ICON[tone]} size={22} className="ui-banner-icon" />
      <div className="ui-banner-body"><div className="t-subhead" style={{ fontWeight: 600 }}>{title}</div>{message && <div className="t-footnote t-label-2">{message}</div>}</div>
      {action}
      {onDismiss && <button type="button" className="ui-banner-x" aria-label="Chiudi" onClick={onDismiss}><Icon name="X" size={16} strokeWidth={2.5} /></button>}
    </div>
  );
}
