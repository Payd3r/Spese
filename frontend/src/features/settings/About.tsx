import { useState } from 'react';
import { Section, Row, Button } from '@/ui';
import { nav, usePwaUpdate, openUpdateSheet, openInstallSheet, isStandalone, isIOS, toast, haptic, copyText, Copyable, useOnline } from '@/app';
import { useSync } from '@/contexts/SyncContext';
import { SubPage, Tile, useLoad } from './shared';
import { sx, errMsg, fmtDateTime } from './api';
import { getTheme, getAccent } from '@/native/theme';
import { getTextSize, getReduceMotion } from './appearance';

const webhookUrl = () => `${location.origin}/api/webhooks/quick-expense`;

export default function About() {
  const online = useOnline();
  const sync = useSync();
  const upd = usePwaUpdate();
  const [checking, setChecking] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const { data: info } = useLoad(async () => (await sx.appInfo()).data);

  const check = async () => {
    setChecking(true);
    try { const found = await upd.check(); if (found) openUpdateSheet(); else { toast('App aggiornata'); haptic('light'); } }
    catch { toast.error('Controllo non riuscito'); }
    setChecking(false);
  };

  const download = async (format: 'json' | 'csv') => {
    setExporting(format);
    try {
      const res = await sx.exportData(format);
      const blob = new Blob([res.data], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `tracking-spese-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      haptic('success'); toast.success(`Esportazione ${format.toUpperCase()} pronta`);
    } catch (e) { haptic('error'); toast.error(errMsg(e, 'Esportazione non riuscita')); }
    setExporting(null);
  };

  const diagnostics = () => JSON.stringify({
    app: { version: upd.version, build: upd.build, server: info?.version ?? null, serverBuild: info?.buildTime ?? null, commit: info?.commit ?? null },
    device: { ua: navigator.userAgent, standalone: isStandalone(), ios: isIOS(), online: navigator.onLine, lang: navigator.language, viewport: `${innerWidth}x${innerHeight}@${devicePixelRatio}` },
    state: { apiReachable: sync.isFullyOnline, pendingOps: sync.pendingCount, needRefresh: upd.needRefresh, lastUpdateCheck: upd.lastCheck ? new Date(upd.lastCheck).toISOString() : null,
      theme: getTheme(), accent: getAccent(), textSize: getTextSize(), reduceMotion: getReduceMotion(),
      push: 'Notification' in window ? Notification.permission : 'unsupported', sw: 'serviceWorker' in navigator && !!navigator.serviceWorker.controller },
  }, null, 2);

  return (
    <SubPage title="Info">
      <Section title="Versione">
        <Row title="App" value={`${upd.version} (${upd.build})`} />
        <Row title="Server" value={info ? info.version : '—'} />
        {info?.buildTime && <Row title="Build server" value={fmtDateTime(info.buildTime)} />}
        <Row leading={<Tile icon="RefreshCw" color="blue" />} title="Cerca aggiornamenti" subtitle={upd.needRefresh ? 'Aggiornamento disponibile' : upd.lastCheck ? `Ultimo controllo ${fmtDateTime(new Date(upd.lastCheck).toISOString())}` : undefined}
          accessory={upd.needRefresh ? undefined : 'chevron'} value={upd.needRefresh ? 'Installa' : checking ? 'Controllo…' : undefined} disabled={checking || !online} onClick={upd.needRefresh ? openUpdateSheet : check} />
      </Section>

      <Section title="App">
        <Row leading={<Tile icon="Smartphone" color="green" />} title="Installa l'app" subtitle={isStandalone() ? 'Già installata' : 'Guida passo passo'} accessory="chevron" onClick={() => openInstallSheet()} />
        <Row leading={<Tile icon="ShieldCheck" color="indigo" />} title="Privacy" accessory="chevron" onClick={() => nav.push('/more/privacy')} />
      </Section>

      <Section title="Esporta dati" footer="Scarica movimenti (CSV) o l'archivio completo con conti e categorie (JSON).">
        <div className="st-field-row" style={{ flexDirection: 'row' }}>
          <Button variant="tinted" size="medium" fullWidth loading={exporting === 'csv'} disabled={!online || !!exporting} onClick={() => download('csv')}>CSV</Button>
          <Button variant="tinted" size="medium" fullWidth loading={exporting === 'json'} disabled={!online || !!exporting} onClick={() => download('json')}>JSON</Button>
        </div>
      </Section>

      <Section title="Webhook spesa rapida" footer="POST con header Authorization: Bearer (chiave WEBHOOK_API_KEY del server), per esempio da un'automazione Comandi.">
        <div className="st-field-row">
          <Copyable value={webhookUrl()} label="URL copiato"><span className="t-footnote st-mono">{webhookUrl()}</span></Copyable>
          <Button variant="tinted" size="small" onClick={() => copyText(webhookUrl(), 'URL copiato')}>Copia URL</Button>
        </div>
      </Section>

      <Section title="Diagnostica" footer="Copia un riepilogo tecnico (nessun dato finanziario) da condividere in caso di problemi.">
        <div className="st-field-row"><Button variant="tinted" size="medium" onClick={() => copyText(diagnostics(), 'Diagnostica copiata')}>Copia diagnostica</Button></div>
      </Section>
    </SubPage>
  );
}
