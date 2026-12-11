import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { cx } from './lib/cx';
import { Spinner } from './feedback';

interface PageCtx { el: HTMLElement | null }
const PageContext = createContext<PageCtx>({ el: null });
/** Nearest Page scroll container (null outside a Page). */
export function useScrollRoot(): HTMLElement | null { return useContext(PageContext).el; }

export interface PageProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  /** reserve space for the floating tab bar (default true) */
  tabbar?: boolean;
  /** pull-to-refresh; promise resolves when done */
  onRefresh?: () => Promise<unknown> | void;
  /** extra padding bottom (px) */
  padBottom?: number;
  /** ref to the scroll element (e.g. scroll-to-top on tab re-tap) */
  scrollRef?: React.MutableRefObject<HTMLElement | null>;
  onScroll?: (e: React.UIEvent<HTMLDivElement>) => void;
  'aria-label'?: string;
}

const THRESHOLD = 64;

/**
 * Scroll container of a screen. Positioned absolutely: parent must be `position: relative` with a size.
 * `data-scroll-root` is read by native/* (keyboard dismiss, scroll-to-top). NavBar reads scroll via context.
 */
export function Page({ children, className, style, tabbar = true, onRefresh, padBottom = 0, scrollRef, onScroll, ...rest }: PageProps) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const indRef = useRef<HTMLDivElement>(null);
  const refreshing = useRef(false);
  const [busy, setBusy] = useState(false);

  const setRef = useCallback((n: HTMLDivElement | null) => {
    setEl(n);
    if (scrollRef) scrollRef.current = n;
  }, [scrollRef]);

  useEffect(() => {
    if (!el || !onRefresh) return;
    let startY = 0, dy = 0, active = false;
    const apply = (d: number, anim: boolean) => {
      const t = `${d}px`;
      for (const n of [innerRef.current, indRef.current]) if (n) n.style.transition = anim ? 'transform 350ms var(--ease-spring)' : 'none';
      if (innerRef.current) innerRef.current.style.transform = d ? `translate3d(0,${t},0)` : '';
      if (indRef.current) { indRef.current.style.transform = `translate3d(0,${d - 44}px,0)`; indRef.current.style.opacity = String(Math.min(1, d / THRESHOLD)); }
    };
    const start = (e: TouchEvent) => { if (e.touches[0].clientX <= 28) { active = false; return; } if (el.scrollTop <= 0 && !refreshing.current) { startY = e.touches[0].clientY; active = true; dy = 0; } else active = false; };
    const move = (e: TouchEvent) => {
      if (!active) return;
      if (document.documentElement.classList.contains('nav-swiping')) { active = false; if (dy) apply(0, false); dy = 0; return; }
      const d = e.touches[0].clientY - startY;
      if (d <= 0) { if (dy) apply(0, false); dy = 0; return; }
      if (el.scrollTop > 0) return;
      if (e.cancelable) e.preventDefault();
      dy = Math.min(120, d * 0.5);
      apply(dy, false);
    };
    const end = async () => {
      if (!active) return;
      active = false;
      if (dy >= THRESHOLD * 0.8 && !refreshing.current) {
        refreshing.current = true; setBusy(true);
        apply(56, true);
        try { await onRefresh(); } finally { refreshing.current = false; setBusy(false); apply(0, true); }
      } else apply(0, true);
      dy = 0;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [el, onRefresh]);

  return (
    <PageContext.Provider value={{ el }}>
      <div ref={setRef} data-scroll-root className={cx('ui-page', className)} onScroll={onScroll} {...rest}
        style={{ paddingBottom: `calc(${tabbar ? 'var(--tabbar-h) + ' : 'var(--sab) + '}var(--s-6) + ${padBottom}px)`, ...style }}>
        {onRefresh && <div ref={indRef} className="ui-ptr" aria-hidden={!busy}><Spinner size={22} /></div>}
        <div ref={innerRef} className="ui-page-inner">{children}</div>
      </div>
    </PageContext.Provider>
  );
}
