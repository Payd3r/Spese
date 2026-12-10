import { createElement, useCallback, useEffect, useState } from 'react';
import { Section, Row, Button, Switch, Banner, Icon } from '@/ui';
import { Sheet, presentSheet, useSheetControls, toast, haptic, openInstallSheet, isIOS, isStandalone, useOnline } from '@/app';
import { api } from '@/lib/api';
import { isPushSupported, subscribeToPush, unsubscribeFromPush } from '@/lib/push';
import { SubPage, Tile } from './shared';
import { errMsg } from './api';

interface PushState { supported: boolean; permission: NotificationPermission | 'unsupported'; subscribed: boolean; serverCount: number | null; serverEnabled: boolean | null }

async function readState(): Promise<PushState> {
  const supported = isPushSupported();
  let subscribed = false;
  if (supported) {
    try { const reg = await navigator.serviceWorker.ready; subscribed = !!(await reg.pushManager.getSubscription()); } catch { /* ignore */ }
  }
  let serverCount: number | null = null, serverEnabled: boolean | null = null;
  try { const { data } = await api.push.getStatus(); serverCount = data.count ?? null; serverEnabled = !!data.enabled; } catch { /* offline */ }
  return { supported, permission: supported ? Notification.permission : 'unsupported', subscribed, serverCount, serverEnabled };
}

/** Explains why we ask, then requests the permission from the tap on "Attiva" (user gesture). */
function PushPermissionSheet({ onDone }: { onDone: () => void }) {
  const { dismiss } = useSheetControls();
  const [busy, setBusy] = useState(false);
  const enable = async () => {
    setBusy(true); haptic('medium');
    try {
      await subscribeToPush({ getVapidPublicKey: () => api.push.getVapidPublicKey(), subscribe: (s) => api.push.subscribe(s) });
      haptic('success'); toast.success('Notifiche attivate'); dismiss(); onDone();
    } catch (e) { haptic('error'); toast.error(errMsg(e, 'Impossibile attivare le notifiche')); setBusy(false); onDone(); }
  };
  return (
    <Sheet detent="auto" title="Attiva le notifiche"
      footer={<div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}>
        <Button fullWidth loading={busy} onClick={enable}>Attiva notifiche</Button>
        <Button fullWidth variant="plain" disabled={busy} onClick={dismiss}>Non ora</Button>
      </div>}>
      <div className="st-hero">
        <div className="st-hero-ico"><Icon name="Bell" size={30} /></div>
        <div className="t-title3">Resta aggiornato</div>
        <p className="t-subhead t-label-2">Riceverai un avviso per nuove spese importate dalle banche, consensi in scadenza e movimenti da rivedere. Nessuna pubblicità: puoi disattivarle quando vuoi.</p>
        <p className="t-footnote t-label-2">Dopo il tocco su “Attiva notifiche” iOS ti chiederà il permesso.</p>
      </div>
    </Sheet>
  );
}

export default function Notifications() {
  const online = useOnline();
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => { setSt(await readState()); }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const needsInstall = isIOS() && !isStandalone();
  const on = !!st?.subscribed && st.permission === 'granted';
  const denied = st?.permission === 'denied';

  const toggle = async (v: boolean) => {
    if (v) { presentSheet(createElement(PushPermissionSheet, { onDone: () => { void refresh(); } })); return; }
    setBusy(true);
    try { await unsubscribeFromPush({ unsubscribe: (e) => api.push.unsubscribe(e) }); haptic('success'); toast.success('Notifiche disattivate'); }
    catch (e) { haptic('error'); toast.error(errMsg(e)); }
    setBusy(false); await refresh();
  };
  const test = async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification('Tracking Spese', { body: 'Notifica di prova: tutto funziona.', icon: '/icon-192.png', tag: 'test' });
      haptic('success');
    } catch (e) { haptic('error'); toast.error(errMsg(e, 'Notifica di prova non riuscita')); }
  };

  return (
    <SubPage title="Notifiche" onRefresh={refresh}>
      {needsInstall && (
        <div className="st-pad" style={{ marginBottom: 12 }}><Banner tone="warning" title="Installa l'app per le notifiche" message="Su iPhone le notifiche funzionano solo dall'app aggiunta alla schermata Home."
          action={<Button size="small" variant="tinted" onClick={() => openInstallSheet()}>Come fare</Button>} /></div>
      )}
      {st && !st.supported && !needsInstall && <div className="st-pad" style={{ marginBottom: 12 }}><Banner tone="negative" title="Non supportate" message="Questo browser non supporta le notifiche push." /></div>}
      {denied && <div className="st-pad" style={{ marginBottom: 12 }}><Banner tone="warning" title="Permesso negato" message="Riattivalo da Impostazioni di iOS → Notifiche → Tracking Spese." /></div>}

      <Section footer="Avvisi per nuove spese bancarie, consensi in scadenza e movimenti da rivedere.">
        <Row leading={<Tile icon="Bell" color="red" />} title="Notifiche push" accessory={<Switch aria-label="Notifiche push" checked={on} disabled={!st || !st.supported || denied || busy || !online || needsInstall} onChange={toggle} />} />
      </Section>
      <Section title="Stato">
        <Row title="Permesso" value={!st ? '…' : { granted: 'Consentito', denied: 'Negato', default: 'Da richiedere', unsupported: 'Non supportato' }[st.permission]} />
        <Row title="Questo dispositivo" value={st ? (on ? 'Registrato' : 'Non registrato') : '…'} />
        <Row title="Dispositivi sul server" value={st?.serverCount ?? '—'} />
      </Section>
      <div className="st-pad"><Button variant="tinted" disabled={!on} onClick={test}>Invia notifica di prova</Button></div>
    </SubPage>
  );
}
