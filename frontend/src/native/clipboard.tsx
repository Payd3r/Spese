import { type ReactNode, useRef } from 'react';
import { haptic } from './haptics';
import { toast } from './toast';

export async function copyText(text: string, label = 'Copiato') {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;font-size:16px';
      document.body.appendChild(ta); ta.focus({ preventScroll: true }); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    haptic('success');
    toast(label, { kind: 'success', duration: 1600 });
    return true;
  } catch {
    toast('Impossibile copiare', { kind: 'error' });
    return false;
  }
}

/**
 * Text the user is allowed to copy. Long-press (or tap with `copyOnTap`) copies `value`.
 * Also enables text selection inside (`data-copyable`).
 */
export function Copyable({
  value, children, label, copyOnTap, className, style,
}: { value: string; children?: ReactNode; label?: string; copyOnTap?: boolean; className?: string; style?: React.CSSProperties }) {
  const timer = useRef<number>();
  const fired = useRef(false);
  const start = () => {
    fired.current = false;
    timer.current = window.setTimeout(() => { fired.current = true; copyText(value, label ?? 'Copiato'); }, 500);
  };
  const cancel = () => window.clearTimeout(timer.current);
  return (
    <span
      data-copyable
      className={className}
      style={style}
      onTouchStart={start}
      onTouchMove={cancel}
      onTouchEnd={cancel}
      onTouchCancel={cancel}
      onClick={() => { if (copyOnTap && !fired.current) copyText(value, label ?? 'Copiato'); }}
    >
      {children ?? value}
    </span>
  );
}
