/** Haptics via the iOS 18 `<input type=checkbox switch>` trick. No-op elsewhere. */
export type HapticKind = 'light' | 'medium' | 'selection' | 'success' | 'error';

const KEY = 'ui_haptics';
let label: HTMLLabelElement | null = null;

export function setHapticsEnabled(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
}
export function isHapticsEnabled(): boolean {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}

function ensure() {
  if (label) return label;
  label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  input.addEventListener('focus', () => input.blur());
  label.appendChild(input);
  document.body.appendChild(label);
  return label;
}

const tick = () => ensure().click();
const PATTERNS: Record<HapticKind, number[]> = {
  selection: [0],
  light: [0],
  medium: [0, 70],
  success: [0, 90],
  error: [0, 70, 140],
};

export function haptic(kind: HapticKind = 'light') {
  if (typeof document === 'undefined' || !isHapticsEnabled()) return;
  try {
    PATTERNS[kind].forEach((d) => (d === 0 ? tick() : setTimeout(tick, d)));
  } catch { /* ignore */ }
}
