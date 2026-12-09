/** Theme + accent applied on <html> (tokens live in styles/tokens.css). */
export type ThemeMode = 'auto' | 'light' | 'dark';
export type Accent = 'blue' | 'green' | 'orange' | 'purple' | 'pink';

const T = 'ui_theme';
const A = 'ui_accent';
const BG = { dark: '#000000', light: '#F2F2F7' };

export function getTheme(): ThemeMode {
  try { const v = localStorage.getItem(T); if (v === 'auto' || v === 'light' || v === 'dark') return v; } catch { /* */ }
  return 'dark';
}
export function getAccent(): Accent {
  try { const v = localStorage.getItem(A) as Accent | null; if (v) return v; } catch { /* */ }
  return 'blue';
}

function syncMeta() {
  const mode = getTheme();
  const dark = mode === 'dark' || (mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const color = dark ? BG.dark : BG.light;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  const m = document.createElement('meta');
  m.name = 'theme-color';
  m.content = color;
  document.head.appendChild(m);
  document.documentElement.style.backgroundColor = color;
}

export function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = getTheme();
  root.dataset.accent = getAccent();
  syncMeta();
}
export function setTheme(mode: ThemeMode) { try { localStorage.setItem(T, mode); } catch { /* */ } applyTheme(); }
export function setAccent(a: Accent) { try { localStorage.setItem(A, a); } catch { /* */ } applyTheme(); }

export function installTheme() {
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (getTheme() === 'auto') syncMeta(); });
}
