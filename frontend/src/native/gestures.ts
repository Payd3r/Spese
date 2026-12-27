/** Blocks every browser-owned gesture: zoom, callout, selection, drag, edge-swipe, rubber-band. */
const INTERACTIVE = 'button,a,input,textarea,select,label,summary,[role="button"],[role="tab"],[data-tap]';

const isDesktopPointer = () =>
  typeof window !== 'undefined' && window.matchMedia('(any-hover: hover) and (any-pointer: fine), (min-width: 1024px)').matches;

export function installGestures() {
  const opt = { passive: false } as const;
  const stop = (e: Event) => e.preventDefault();

  // pinch zoom (Safari gesture events)
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((n) => document.addEventListener(n, stop, opt));
  // multi-touch move
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, opt);

  // browser edge back/forward swipe (touch only)
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (t && (t.clientX < 22 || t.clientX > window.innerWidth - 22) && e.cancelable) e.preventDefault();
  }, opt);

  // double-tap zoom on non-interactive targets (touch only)
  let lastEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    const target = e.target as Element | null;
    if (now - lastEnd < 300 && target && !target.closest?.(INTERACTIVE) && e.cancelable) e.preventDefault();
    lastEnd = now;
  }, opt);

  // callout / context menu / drag (mobile touch only; desktop preserves native selection, copy & context menus)
  document.addEventListener('contextmenu', (e) => {
    if (isDesktopPointer()) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input,textarea,[data-copyable]')) return;
    e.preventDefault();
  });
  document.addEventListener('dragstart', (e) => {
    if (isDesktopPointer() && !(e.target instanceof HTMLImageElement) && !(e.target instanceof HTMLAnchorElement)) return;
    e.preventDefault();
  });
  document.addEventListener('selectstart', (e) => {
    if (isDesktopPointer()) return;
    const t = e.target as Node | null;
    const el = t instanceof Element ? t : t?.parentElement;
    if (el?.closest('input,textarea,.selectable,[data-copyable]')) return;
    e.preventDefault();
  });

  // copy policy: mobile locks copy to inputs/[data-copyable]; desktop allows normal copy
  document.addEventListener('copy', (e) => {
    if (isDesktopPointer()) return;
    const sel = document.getSelection();
    const node = sel?.anchorNode;
    const el = node instanceof Element ? node : node?.parentElement;
    const active = document.activeElement as HTMLElement | null;
    const inInput = !!active && (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && !/^(checkbox|radio|button|submit)$/.test((active as HTMLInputElement).type)));
    if (inInput || el?.closest('[data-copyable]')) return;
    e.preventDefault();
  });

  // Never allow the document itself to scroll (rubber-band): only inner scrollers move.
  document.addEventListener('scroll', () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (e.defaultPrevented || e.touches.length !== 1) return;
    let el = e.target as HTMLElement | null;
    while (el && el !== document.body) {
      const cs = getComputedStyle(el);
      const oy = cs.overflowY, ox = cs.overflowX;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) return;
      if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1) return;
      if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'range') return;
      el = el.parentElement;
    }
    if (e.cancelable) e.preventDefault(); // nothing scrollable under the finger
  }, opt);

  // images/links never draggable
  const noDrag = (root: ParentNode) =>
    root.querySelectorAll?.('img,a').forEach((n) => n.setAttribute('draggable', 'false'));
  noDrag(document);
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
    if (n instanceof Element) { if (n.matches('img,a')) n.setAttribute('draggable', 'false'); noDrag(n); }
  }))).observe(document.body, { childList: true, subtree: true });
}
