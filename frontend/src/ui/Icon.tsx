import { ICONS, type IconName } from './icons';
import { categoryColor } from './lib/colors';
import { cx } from './lib/cx';

export interface IconProps {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: React.CSSProperties;
  /** accessible label; without it the icon is decorative */
  label?: string;
}

/** Lucide icon by name ("Wallet" or "lucide:Wallet"). Unknown -> Tag. Stroke 1.75. */
export function Icon({ name, size = 22, strokeWidth = 1.75, className, style, label }: IconProps) {
  const key = name.replace(/^lucide:/, '');
  const C = ICONS[key] ?? ICONS.Tag;
  return <C size={size} strokeWidth={strokeWidth} className={className} style={style} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined} />;
}

const isLucide = (s?: string | null) => !!s && s.startsWith('lucide:');

/**
 * Category icon from DB: "lucide:Name" -> Icon, any other string (legacy emoji) -> glyph, empty -> Tag.
 * Renders bare glyph (no tile); wrap in IconTile for the colored square.
 */
export function CategoryIcon({ icon, size = 18, className }: { icon?: string | null; size?: number; className?: string }) {
  if (!icon) return <Icon name="Tag" size={size} className={className} />;
  if (isLucide(icon)) return <Icon name={icon} size={size} className={className} />;
  return <span aria-hidden className={cx('ui-emoji', className)} style={{ fontSize: size * 0.95, lineHeight: 1 }}>{icon}</span>;
}

export { categoryColor };
