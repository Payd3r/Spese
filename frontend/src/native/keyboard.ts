import { useSyncExternalStore } from 'react';
import { createStore } from './store';

/**
 * visualViewport -> CSS vars on <html>:
 *  --vv-h  height of the visual viewport    --vv-top  its offset
 *  --kb-h  keyboard height (0 closed)       --acc-h   accessory bar height (0/44)
 *  --app-h = --vv-h - --acc-h               class `kb-open` when keyboard is up
 */
const state = createStore({ open: false, height: 0, field: false });
const TEXT = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]):not([type=file]),textarea,[contenteditable="true"]';

export function useKeyboard() {
  return state.use((s) => s);
}
export const keyboardState = () => state.get();

export function isTextField(el: Element | null): el is HTMLElement {
  return !!el && (el as HTMLElement).matches?.(TEXT);
}

export function blurActive() {
  const a = document.activeElement as HTMLElement | null;
  if (a && isTextField(a)) a.blur();
}

/** Focus without Safari's own scroll. */
export function focusNoScroll(el: HTMLElement | null) {
  el?.focus({ preventScroll: true });
}

function scroller(el: HTMLElement): HTMLElement | null {
  let p = el.parentElement;
  while (p && p !== document.body) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
    p = p.parentElement;
  }
  return null;
}

/** Custom replacement for Safari's auto-scroll: keep the field fully visible above the keyboard. */
export function scrollFocusedIntoView(el: HTMLElement | null = document.activeElement as HTMLElement | null, force = false) {
  if (!el || !isTextField(el)) return;
  const sc = scroller(el);
  if (!sc) return;
  const vv = window.visualViewport;
  const vvBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  const r = el.getBoundingClientRect();
  const sr = sc.getBoundingClientRect();
  // a sheet still sliding in has its content off-screen: don't scroll toward it (the delayed retries handle the settled layout)
  const sheet = sc.closest('.nv-sheet');
  if (!force && sheet && r.top > vvBottom + 40 && sheet.getBoundingClientRect().top > window.innerHeight * 0.15) return;
  // visible band = scroller box (already ends above a sticky footer) clipped by the keyboard
  const bottomLimit = Math.min(vvBottom, sr.bottom) - 12;
  // edge to edge: the sticky header covers the top of a page scroller
  const navBottom = sc.querySelector('.ui-navbar')?.getBoundingClientRect().bottom ?? 0;
  const topLimit = Math.max(sr.top, navBottom, 0) + 12;
  if (r.bottom > bottomLimit) sc.scrollBy({ top: r.bottom - bottomLimit, behavior: 'smooth' });
  else if (r.top < topLimit) sc.scrollBy({ top: r.top - topLimit, behavior: 'smooth' });
}

function fields(from: HTMLElement): HTMLElement[] {
  const scope = from.closest('.nv-sheet, .nv-screen') || document.body;
  return Array.from(scope.querySelectorAll<HTMLElement>(TEXT)).filter(
    (n) => !(n as HTMLInputElement).disabled && !(n as HTMLInputElement).readOnly && n.offsetParent !== null,
  );
}
export function focusSibling(dir: 1 | -1) {
  const a = document.activeElement as HTMLElement | null;
  if (!a) return false;
  const list = fields(a);
  const next = list[list.indexOf(a) + dir];
  if (!next) return false;
  focusNoScroll(next);
  scrollFocusedIntoView(next, true);
  return true;
}
export function hasSibling(dir: 1 | -1) {
  const a = document.activeElement as HTMLElement | null;
  if (!a) return false;
  const list = fields(a);
  return !!list[list.indexOf(a) + dir];
}

export function installKeyboard() {
  const root = document.documentElement;
  const vv = window.visualViewport;
  let raf = 0;

  const update = () => {
    raf = 0;
    const h = vv ? vv.height : window.innerHeight;
    const top = vv ? vv.offsetTop : 0;
    const kb = Math.max(0, Math.round(window.innerHeight - h - top));
    const open = kb > 100;
    // iOS draws its own form-assistant bar (^ v Fine) above the keyboard: a custom accessory would duplicate it
    const field = false;
    root.style.setProperty('--vv-h', `${Math.round(h)}px`);
    root.style.setProperty('--vv-top', `${Math.round(top)}px`);
    root.style.setProperty('--kb-h', `${open ? kb : 0}px`);
    root.style.setProperty('--acc-h', field ? '44px' : '0px');
    root.classList.toggle('kb-open', open);
    const s = state.get();
    const resized = s.open !== open || s.height !== kb;
    if (resized || s.field !== field) state.set({ open, height: open ? kb : 0, field });
    if (top || window.scrollY) window.scrollTo(0, 0);
    // keyboard (re)sized under a focused field: keep it above the keyboard/footer
    if (open && resized && isTextField(document.activeElement)) scrollFocusedIntoView(document.activeElement as HTMLElement);
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };

  vv?.addEventListener('resize', schedule);
  vv?.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  update();

  // iOS may deliver a single visualViewport resize in the middle of the keyboard animation (height still ~full) and no more:
  // while a text field is focused (and shortly after it blurs) re-measure on a timer so --kb-h / kb-open never go stale.
  let poll = 0, pollUntil = 0;
  const startPoll = () => {
    pollUntil = Date.now() + 1500;
    if (poll) return;
    poll = window.setInterval(() => {
      update();
      if (!isTextField(document.activeElement) && Date.now() > pollUntil) { window.clearInterval(poll); poll = 0; }
    }, 120);
  };

  document.addEventListener('focusin', (e) => {
    const t = e.target as HTMLElement;
    if (!isTextField(t)) return;
    startPoll();
    schedule();
    [60, 250, 450].forEach((d) => setTimeout(() => { if (document.activeElement === t) scrollFocusedIntoView(t); }, d));
  });
  document.addEventListener('focusout', () => { startPoll(); setTimeout(schedule, 50); });

  // interactive dismiss: scrolling a page/sheet downward-drag while typing, or tapping outside
  let sy = 0, moved = false;
  document.addEventListener('touchstart', (e) => { sy = e.touches[0].clientY; moved = false; }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!state.get().open || moved) return;
    const dy = e.touches[0].clientY - sy;
    const t = e.target as HTMLElement;
    if (Math.abs(dy) > 14 && !t.closest?.('textarea')) {
      moved = true;
      if (dy > 0 || t.closest?.('.nv-sheet-head,.nv-grabber-area')) blurActive();
    }
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (moved || !isTextField(document.activeElement)) return;
    const t = e.target as HTMLElement;
    if (!t.closest?.(`${TEXT},button,a,label,[role="button"],[role="option"],[data-keep-keyboard],.nv-kb-acc`)) blurActive();
  }, { passive: true });
}
