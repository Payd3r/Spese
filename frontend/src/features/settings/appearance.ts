/** Appearance extras (text size, reduce motion) applied on <html>; imported eagerly by routes.ts so they apply at startup. */
import './settings.css';

export type TextSize = 's' | 'm' | 'l' | 'xl';
export const TEXT_SIZES: Array<{ value: TextSize; label: string; scale: number }> = [
  { value: 's', label: 'Piccolo', scale: 0.94 },
  { value: 'm', label: 'Standard', scale: 1 },
  { value: 'l', label: 'Grande', scale: 1.12 },
  { value: 'xl', label: 'Molto grande', scale: 1.25 },
];
const TS = 'ui_textsize';
const RM = 'ui_reduce_motion';

export function getTextSize(): TextSize {
  try { const v = localStorage.getItem(TS) as TextSize | null; if (v && TEXT_SIZES.some((t) => t.value === v)) return v; } catch { /* */ }
  return 'm';
}
export function getReduceMotion(): boolean {
  try { return localStorage.getItem(RM) === 'on'; } catch { return false; }
}
export function applyExtras() {
  const r = document.documentElement;
  const ts = TEXT_SIZES.find((t) => t.value === getTextSize())!;
  r.style.setProperty('--ts', String(ts.scale));
  if (ts.value === 'm') r.removeAttribute('data-textsize'); else r.dataset.textsize = ts.value;
  if (getReduceMotion()) r.dataset.motion = 'reduce'; else r.removeAttribute('data-motion');
}
export function setTextSize(v: TextSize) { try { localStorage.setItem(TS, v); } catch { /* */ } applyExtras(); }
export function setReduceMotion(on: boolean) { try { localStorage.setItem(RM, on ? 'on' : 'off'); } catch { /* */ } applyExtras(); }

applyExtras();
