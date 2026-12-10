import { useEffect, useRef, useState } from 'react';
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

/**
 * iOS navigation bar. Renders a sticky glass bar + (optionally) the large title block.
 * Must live inside <Page>: reads its scroll position via context and updates CSS vars directly (no re-render).
 */
export function NavBar({ title, subtitle, large = true, leading, trailing, back, search, className }: NavBarProps) {
  const root = useScrollRoot();
  const barRef = useRef<HTMLElement>(null);
  const bigRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const bar = barRef.current, big = bigRef.current;
    if (!root || !bar) return;
    if (!large) { bar.style.setProperty('--nb-t', '1'); bar.style.setProperty('--nb-bg', '1'); return; }
    let raf = 0;
    const update = () => {
      raf = 0;
      const st = Math.max(0, root.scrollTop);
      bar.style.setProperty('--nb-t', String(clamp((st - 28) / 14)));
      bar.style.setProperty('--nb-bg', String(clamp((st - 12) / 16)));
      big?.style.setProperty('--nb-lt', String(1 - clamp((st - 6) / 30)));
      setCollapsed(st > 34);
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
      <header ref={barRef} className={cx('ui-navbar', className)} style={{ ['--nb-t' as string]: large ? 0 : 1, ['--nb-bg' as string]: large ? 0 : 1 }}>
        <div className="ui-navbar-bg" aria-hidden />
        <div className="ui-navbar-row">
          <div className="ui-navbar-side ui-navbar-lead">{lead}</div>
          <div className="ui-navbar-title t-headline t-truncate" aria-hidden={large}>{title}</div>
          <div className="ui-navbar-side ui-navbar-trail">{(!large || collapsed) && trailing}</div>
        </div>
      </header>
      {large && (
        <div ref={bigRef} className="ui-largetitle">
          <div className="ui-largetitle-row">
            <h1 className="t-large-title t-truncate">{title}</h1>
            {trailing && !collapsed && <div className="ui-largetitle-actions">{trailing}</div>}
          </div>
          {subtitle && <div className="t-subhead t-label-2">{subtitle}</div>}
          {search && <div className="ui-largetitle-search">{search}</div>}
        </div>
      )}
    </>
  );
}
