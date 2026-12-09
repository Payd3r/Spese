import { useState } from 'react';
import { Sheet } from '@/native/sheet/Sheet';
import { presentSheet, useSheetControls } from '@/native/sheet/store';
import { haptic } from '@/native/haptics';
import { Button, IconTile } from '@/ui';
import { useAuth } from '@/contexts/AuthContext';

const KEY = 'spese_passkey_prompted';

export const passkeyPrompted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } };
const markPrompted = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } };

/** Present the one-time "Attiva Face ID" onboarding sheet (no-op if already shown). */
export function presentPasskeyOnboarding() {
  if (passkeyPrompted()) return;
  markPrompted();
  presentSheet(<PasskeySheet />);
}

function PasskeySheet() {
  const { dismiss } = useSheetControls();
  const { registerPasskey } = useAuth();
  const [busy, setBusy] = useState(false);
  const enable = async () => {
    setBusy(true);
    try { await registerPasskey(); haptic('success'); dismiss(); } catch { setBusy(false); }
  };
  return (
    <Sheet
      detent="auto"
      title="Attiva Face ID"
      footer={
        <div style={{ display: 'grid', gap: 8 }}>
          <Button fullWidth loading={busy} onClick={enable}>Attiva Face ID</Button>
          <Button fullWidth variant="plain" disabled={busy} onClick={dismiss}>Non ora</Button>
        </div>
      }
    >
      <div style={{ display: 'grid', justifyItems: 'center', gap: 12, textAlign: 'center', padding: '12px 24px 8px' }}>
        <IconTile icon="Fingerprint" size={64} />
        <p className="t-body t-label-2" style={{ margin: 0 }}>
          Accedi la prossima volta con un tocco, senza digitare la password. Puoi cambiarlo in Altro, Sicurezza.
        </p>
      </div>
    </Sheet>
  );
}
