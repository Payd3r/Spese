import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sheet, useSheetControls, presentSheet, useIsDesktop } from '@/app';
import { Button, IconButton, Stack } from '@/ui';
import { METRICS, type MetricKey } from './definitions';

function InfoSheet({ k }: { k: MetricKey }) {
  const { dismiss } = useSheetControls();
  const m = METRICS[k];
  return (
    <Sheet detent="medium" title="Come si calcola" footer={<Button fullWidth variant="tinted" onClick={dismiss}>Chiudi</Button>}>
      <Stack gap={12} style={{ padding: '4px 16px 16px' }}>
        <div className="t-headline">{m.title}</div>
        <div className="t-body">{m.formula}</div>
        {m.notes.map((n) => <p key={n} className="t-footnote t-label-2" style={{ margin: 0 }}>{n}</p>)}
      </Stack>
    </Sheet>
  );
}

export const openMetricInfo = (k: MetricKey) => presentSheet(<InfoSheet k={k} />);

function DesktopInfoPopover({ k, anchor, onClose }: { k: MetricKey; anchor: HTMLElement; onClose: () => void }) {
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; origin: string } | null>(null);
  const m = METRICS[k];

  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const pop = popRef.current;
    const w = 310;
    const h = pop?.offsetHeight ?? 160;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 8;
    let top = r.bottom + gap;
    let vOrig = 'top';
    if (top + h > vh - 16 && r.top - h - gap >= 16) {
      top = r.top - h - gap;
      vOrig = 'bottom';
    } else if (top + h > vh - 16) {
      top = Math.max(16, vh - h - 16);
    }
    let left = r.right - w;
    let hOrig = 'right';
    if (left < 16) {
      left = r.left;
      hOrig = 'left';
    }
    left = Math.min(Math.max(16, left), vw - w - 16);
    setPos({ top, left, origin: `${vOrig} ${hOrig}` });
  }, [anchor]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popRef.current?.contains(target) || anchor.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    const onScroll = () => onClose();
    document.addEventListener('mousedown', onDoc, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScroll);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDoc, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScroll);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={popRef}
      role="dialog"
      aria-label={`Come si calcola: ${m.title}`}
      className="dt-info-popover"
      style={{
        top: pos?.top ?? -999,
        left: pos?.left ?? 0,
        transformOrigin: pos?.origin ?? 'top right',
        visibility: pos ? 'visible' : 'hidden',
      }}
    >
      <div className="dt-info-title">{m.title}</div>
      <div className="dt-info-formula">{m.formula}</div>
      {m.notes.map((n) => <p key={n} className="dt-info-note">{m.notes.length > 1 ? `• ${n}` : n}</p>)}
    </div>,
    document.body,
  );
}

/** ⓘ discreto: sheet su mobile, popover ancorato al trigger su desktop. */
export function MetricInfo({ metric, className }: { metric: MetricKey; className?: string }) {
  const isDesktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  return (
    <span ref={wrapRef} className="dt-metric-info-wrap">
      <IconButton
        icon="Info"
        label={`Come si calcola: ${METRICS[metric].title}`}
        variant="plain"
        size={44}
        className={className}
        aria-expanded={isDesktop ? open : undefined}
        style={{ margin: '-12px -10px', color: 'var(--label-3)' }}
        onClick={(e) => {
          e.stopPropagation();
          if (isDesktop) setOpen((v) => !v);
          else openMetricInfo(metric);
        }}
      />
      {isDesktop && open && wrapRef.current && (
        <DesktopInfoPopover k={metric} anchor={wrapRef.current} onClose={() => setOpen(false)} />
      )}
    </span>
  );
}
