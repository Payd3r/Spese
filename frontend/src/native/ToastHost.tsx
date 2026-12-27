import { useRef } from 'react';
import { CheckCircle2, AlertCircle, WifiOff, Info, X } from 'lucide-react';
import { toastStore, dismissToast, type ToastItem } from './toast';
import { haptic } from './haptics';

const ICON = { success: CheckCircle2, error: AlertCircle, offline: WifiOff, info: Info } as const;

function ToastView({ t }: { t: ToastItem }) {
  const ref = useRef<HTMLDivElement>(null);
  const y0 = useRef<number | null>(null);
  const Icon = ICON[t.kind];
  return (
    <div
      ref={ref}
      className={`nv-toast glass is-${t.kind}`}
      role={t.kind === 'error' ? 'alert' : 'status'}
      onTouchStart={(e) => { y0.current = e.touches[0].clientY; }}
      onTouchMove={(e) => {
        if (y0.current == null || !ref.current) return;
        const dy = Math.max(0, e.touches[0].clientY - y0.current);
        ref.current.style.transform = `translateY(${dy}px)`;
        ref.current.style.opacity = String(1 - dy / 120);
      }}
      onTouchEnd={(e) => {
        const dy = e.changedTouches[0].clientY - (y0.current ?? 0);
        y0.current = null;
        if (dy > 36) dismissToast(t.id);
        else if (ref.current) { ref.current.style.transform = ''; ref.current.style.opacity = ''; }
      }}
    >
      <Icon size={18} strokeWidth={1.9} className="nv-toast-icon" aria-hidden />
      <span className="nv-toast-msg t-subhead">{t.message}</span>
      {t.onUndo && (
        <button
          className="nv-toast-undo t-subhead"
          onClick={async () => { haptic('light'); dismissToast(t.id); await t.onUndo?.(); }}
        >
          {t.undoLabel ?? 'Annulla'}
        </button>
      )}
      <button
        type="button"
        className="nv-toast-close"
        aria-label="Chiudi notifica"
        onClick={() => dismissToast(t.id)}
      >
        <X size={14} strokeWidth={2.2} aria-hidden />
      </button>
    </div>
  );
}

export function ToastHost() {
  const items = toastStore.use((s) => s.items);
  return (
    <div className="nv-toast-host vv-box" aria-live="polite">
      <div className="nv-toast-stack">
        {items.map((t) => <ToastView key={t.id} t={t} />)}
      </div>
    </div>
  );
}
