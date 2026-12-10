/** Category / chart colors mapped to CSS tokens. */
export const CATEGORY_TOKENS = ['red', 'orange', 'yellow', 'green', 'mint', 'teal', 'cyan', 'blue', 'indigo', 'purple', 'pink', 'brown', 'gray'] as const;
export type CategoryToken = (typeof CATEGORY_TOKENS)[number];

const HEX_TO_TOKEN: Record<string, CategoryToken> = {
  '#ef4444': 'red', '#dc2626': 'red', '#f97316': 'orange', '#f59e0b': 'orange', '#eab308': 'yellow',
  '#22c55e': 'green', '#10b981': 'mint', '#14b8a6': 'teal', '#06b6d4': 'cyan', '#0ea5e9': 'cyan',
  '#3b82f6': 'blue', '#6366f1': 'indigo', '#8b5cf6': 'purple', '#a855f7': 'purple', '#d946ef': 'pink',
  '#ec4899': 'pink', '#f43f5e': 'pink', '#78716c': 'brown', '#6b7280': 'gray', '#64748b': 'gray',
};

function hashToken(s: string): CategoryToken {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return CATEGORY_TOKENS[h % 12];
}

/**
 * Legacy category color ("gradient-blue", "#ef4444", "blue", undefined) -> token name.
 * `seed` (e.g. category id/name) gives a stable fallback when color is missing.
 */
export function categoryToken(color?: string | null, seed?: string | number): CategoryToken {
  if (color) {
    const c = color.trim().toLowerCase();
    const g = c.replace(/^gradient-/, '').replace(/^c-/, '');
    if ((CATEGORY_TOKENS as readonly string[]).includes(g)) return g as CategoryToken;
    if (HEX_TO_TOKEN[c]) return HEX_TO_TOKEN[c];
  }
  return seed != null ? hashToken(String(seed)) : color ? hashToken(color) : 'gray';
}

/** CSS color string (var) for a category. */
export function categoryColor(color?: string | null, seed?: string | number): string {
  return `var(--c-${categoryToken(color, seed)})`;
}

/** i-th color of a sober series scale: accent tints first, then neutral greys (max 6 distinguishable tones). */
const SERIES = [
  'var(--accent)',
  'color-mix(in srgb, var(--accent) 58%, transparent)',
  'color-mix(in srgb, var(--accent) 32%, transparent)',
  'color-mix(in srgb, var(--label) 46%, transparent)',
  'color-mix(in srgb, var(--label) 28%, transparent)',
  'color-mix(in srgb, var(--label) 14%, transparent)',
];
export function seriesColor(i: number): string {
  return SERIES[Math.min(i, SERIES.length - 1)];
}

export const ACCENTS = ['blue', 'green', 'orange', 'purple', 'pink'] as const;
export type AccentName = (typeof ACCENTS)[number];
/** Apply theme/accent on <html>. Theme: dark|light|auto. */
export function applyAppearance(o: { theme?: 'dark' | 'light' | 'auto'; accent?: AccentName }) {
  const r = document.documentElement;
  if (o.theme) r.dataset.theme = o.theme;
  if (o.accent) r.dataset.accent = o.accent;
}
