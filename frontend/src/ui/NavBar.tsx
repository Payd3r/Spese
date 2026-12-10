import { useEffect, useLayoutEffect, useRef } from 'react';
import { useScrollRoot } from './Page';
import { Icon } from './Icon';
import { cx } from './lib/cx';

export interface NavBarProps {
  title: string;
  /** line under the large title (e.g. date) */
  subtitle?: React.ReactNode;
  /** large title that collapses to inline on scroll (default true) */
  large?: boolean;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  /** shorthand for a back button */
  back?: { label?: string; onClick: () => void };
  /** slot under the large title (SearchField) */
  search?: React.ReactNode;
  className?: string;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Scroll distance (px) over which the large title hands over to the compact bar title. */
const COLLAPSE_FROM = 4;
const COLLAPSE_TO = 36;

/**
 * iOS navigation bar. A compact 44px bar (sticky, glass fades in on scroll) + optional large title.
 * Without leading/back the large title is pulled up under the (empty) bar row, so the page starts right below the status area;
 * trailing actions live in the bar only (no duplicate in the large row) and slide from the title row to the bar centerline.
 * Must live inside <Page>: reads its scroll position via context and updates CSS vars directly (no re-render).
 */
export function NavBar({ title, subtitle, large = true, leading, trailing, back, search, className }: NavBarProps) {
  const root = useScrollRoot();
  const barRef = useRef<HTMLElement>(null);
  const trailRef = useRef<HTMLDivElement>(null);
  const bigRef = useRef<HTMLDivElement>(null);
  const hasLead = !!(back || leading);
  const merged = large && !hasLead; // large title shares the bar row

  // reserve room for trailing actions next to the large title
  useLayoutEffect(() => {
    const big = bigRef.current;
    if (big) big.style.setProperty('--nb-trail-w', merged && trailRef.current ? `${trailRef.current.offsetWidth}px` : '0px');
  });

  useEffect(() => {
    const bar = barRef.current, big = bigRef.current;
    if (!root || !bar) return;
    if (!large) { bar.style.setProperty('--nb-t', '1'); bar.style.setProperty('--nb-bg', '1'); bar.style.setProperty('--nb-p', '1'); return; }
    let raf = 0, last = -1;
    const update = () => {
      raf = 0;
      const st = Math.max(0, root.scrollTop);
      if (st === last) return;
      last = st;
      const p = clamp((st - COLLAPSE_FROM) / (COLLAPSE_TO - COLLAPSE_FROM));
      bar.style.setProperty('--nb-p', String(p));
      bar.style.setProperty('--nb-t', String(clamp((st - 22) / 14)));   // compact title fades in as the large one leaves
      bar.style.setProperty('--nb-bg', String(clamp((st - 14) / 22)));  // glass + hairline
      big?.style.setProperty('--nb-lt', String(1 - clamp((st - 2) / 22)));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => { root.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [root, large]);

  const lead = back ? (
    <button type="button" className="ui-nav-back pressable" onClick={back.onClick} aria-label={back.label ? `Indietro, ${back.label}` : 'Indietro'}>
      <Icon name="ChevronLeft" size={26} strokeWidth={2.25} /><span className="t-body">{back.label}</span>
    </button>
  ) : leading;

  return (
    <>
      <header ref={barRef} className={cx('ui-navbar', merged && 'is-merged', className)} style={{ ['--nb-t' as string]: large ? 0 : 1, ['--nb-bg' as string]: large ? 0 : 1, ['--nb-p' as string]: large ? 0 : 1 }}>
        <div className="ui-navbar-bg" aria-hidden />
        <div className="ui-navbar-row">
          <div className="ui-navbar-side ui-navbar-lead">{lead}</div>
          <div className="ui-navbar-title t-headline t-truncate" aria-hidden={large}>{title}</div>
          <div ref={trailRef} className="ui-navbar-side ui-navbar-trail">{trailing}</div>
        </div>
      </header>
      {large && (
        <div ref={bigRef} className={cx('ui-largetitle', merged && 'is-merged')}>
          <h1 className="t-large-title t-truncate">{title}</h1>
          {subtitle && <div className="t-subhead t-label-2">{subtitle}</div>}
          {search && <div className="ui-largetitle-search">{search}</div>}
        </div>
      )}
    </>
  );
}
