import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Sheet } from '@/native/sheet/Sheet';
import { useSheetControls } from '@/native/sheet/store';
import { haptic } from '@/native/haptics';
import { applyUpdate, snoozeUpdate, APP_VERSION, APP_BUILD } from '../pwa';
import { RELEASE_NOTES } from '../releaseNotes';

export function UpdateSheet({ onClosed }: { onClosed?: () => void }) {
  const { dismiss } = useSheetControls();
  const [busy, setBusy] = useState(false);
  return (
    <Sheet detent="auto" title="Aggiornamento disponibile" onClosed={onClosed}
      onDismissAttempt={() => { snoozeUpdate(); }}
      footer={
        <>
          <button className="nv-btn" disabled={busy} onClick={async () => { haptic('medium'); setBusy(true); await applyUpdate(); }}>
            {busy ? <RefreshCw size={18} className="is-spinning" /> : null}{busy ? 'Aggiornamento…' : 'Aggiorna ora'}
          </button>
          <button className="nv-btn is-plain" disabled={busy} onClick={() => { snoozeUpdate(); dismiss(); }}>Più tardi</button>
        </>
      }
    >
      <div className="nv-hero">
        <div className="nv-hero-ico"><RefreshCw size={30} strokeWidth={1.75} /></div>
        <div className="t-title3">Nuova versione pronta</div>
        <div className="t-footnote nv-muted">L'app si riavvierà una sola volta. Le operazioni offline in coda vengono prima sincronizzate.</div>
        <div className="t-caption nv-muted tabular">Versione {APP_VERSION} · build {APP_BUILD}</div>
        <ul className="nv-notes t-subhead">{RELEASE_NOTES.map((n) => <li key={n}>{n}</li>)}</ul>
      </div>
    </Sheet>
  );
}
