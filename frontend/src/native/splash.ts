/**
 * Splash screen controller. The markup/CSS live inline in index.html (#splash) so it paints before any JS.
 * Call hideSplash() once the first real data is ready. Idempotent; the node is removed after the fade-out.
 * Fallback: auto-hides 1.5s after navigation start even if nobody calls it.
 */
const FADE_MS = 120;
let hiding = false;

export function hideSplash(): void {
  if (hiding) return;
  hiding = true;
  const el = document.getElementById('splash');
  if (!el) return;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let removed = false;
  const remove = () => { if (removed) return; removed = true; el.remove(); document.documentElement.classList.remove('has-splash'); };
  el.classList.add('is-hiding');
  el.addEventListener('transitionend', remove, { once: true });
  window.setTimeout(remove, reduce ? 60 : FADE_MS + 80); // safety net if transitionend never fires
}

export function isSplashVisible(): boolean {
  return !hiding && !!document.getElementById('splash');
}

if (typeof window !== 'undefined') {
  const elapsed = typeof performance !== 'undefined' ? performance.now() : 0;
  window.setTimeout(hideSplash, Math.max(0, 1500 - elapsed));
}
