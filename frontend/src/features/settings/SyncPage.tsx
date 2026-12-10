import { friendlyError } from '@/app/sheets/SyncSheet';
import { useState } from 'react';
import { Section, Row, Button, Badge, Spinner, Icon } from '@/ui';
import { nav, openSyncSheet, toast, haptic, useOnline } from '@/app';
import { useSync } from '@/contexts/SyncContext';
import { api } from '@/lib/api';
import { SubPage, Tile, useLoad, LoadState } from './shared';
import { ago, errMsg, type AiStatus, type BankStatus } from './api';

interface Overview { krakenConfigured?: boolean; holdings?: Array<{ lastPriceAt?: string | null }> }

export default function SyncPage() {
  const online = useOnline();
  const sync = useSync();
  const [busy, setBusy] = useState<string | null>(null);
  const { data, error, loading, reload } = useLoad(async () => {
    const [b, a, w] = await Promise.allSettled([api.banking.getStatus(), api.ai.status(), api.wealth.overview()]);
    return {
      banks: b.status === 'fulfilled' ? (b.value.data as BankStatus).sessions : null,
      ai: a.status === 'fulfilled' ? (a.value.data as AiStatus) : null,
      w: w.status === 'fulfilled' ? (w.value.data as Overview) : null,
    };
  }, { poll: (d) => (d?.ai?.run.running ? 3000 : false) });

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key); haptic('light');
    try { await fn(); haptic('success'); toast.success(ok); await reload(); } catch (e) { haptic('error'); toast.error(errMsg(e)); }
    setBusy(null);
  };
  const priceAt = data?.w?.holdings?.map((h) => h.lastPriceAt).filter(Boolean).sort().pop() ?? null;
  const ai = data?.ai;

  return (
    <SubPage title="Sincronizzazione" onRefresh={reload}>
      <Section title="App" footer="Le operazioni fatte offline vengono inviate appena torna la connessione.">
        <Row leading={<Tile icon="Wifi" color="green" />} title="Connessione"
          value={<span className={sync.isFullyOnline ? 'st-ok' : 'st-warn'}>{sync.isFullyOnline ? 'Online' : sync.isOnline ? 'Server non raggiungibile' : 'Offline'}</span>} />
        <Row leading={<Tile icon="Inbox" color="orange" />} title="Coda offline" accessory="chevron" value={sync.pendingCount} onClick={() => openSyncSheet()} />
      </Section>

      <LoadState loading={loading} error={data ? null : error} onRetry={reload} />
      {data && (
        <>
          <Section title="Banche" footer="Lo stato è solo in lettura: la sincronizzazione bancaria si avvia da Banche.">
            {data.banks?.length ? data.banks.map((s) => (
              <Row key={s.id} leading={<Tile icon="Landmark" color="indigo" />} title={s.aspsp_name}
                subtitle={s.last_sync_error ? <span className="st-err">{friendlyError(s.last_sync_error)}</span> : undefined} value={ago(s.last_sync_at)} />
            )) : <Row title={data.banks ? 'Nessuna banca collegata' : 'Stato non disponibile'} />}
            <Row title="Gestisci banche" accessory="chevron" onClick={() => nav.push('/more/banks')} />
          </Section>

          <Section title="Kraken e prezzi">
            <Row leading={<Tile icon="Bitcoin" color="purple" />} title="Kraken" value={data.w?.krakenConfigured ? 'Collegato' : 'Non configurato'} />
            <Row leading={<Tile icon="TrendingUp" color="teal" />} title="Prezzi ETF" value={ago(priceAt)} />
            <div className="st-field-row">
              <Button variant="tinted" size="medium" loading={busy === 'w'} disabled={!online || !data.w} leading={<Icon name="RefreshCw" size={18} />}
                onClick={() => run('w', () => api.wealth.sync(), 'Patrimonio aggiornato')}>Aggiorna prezzi e Kraken</Button>
            </div>
          </Section>

          <Section title="Intelligenza artificiale">
            <Row leading={<Tile icon="Sparkles" color="pink" />} title="Elaborazione"
              subtitle={ai ? (ai.run.running ? `In corso ${ai.run.done + ai.run.failed}/${ai.run.total}` : `Ultima: ${ago(ai.run.finishedAt)}`) : undefined}
              value={!ai ? 'Non disponibile' : ai.run.running ? <Spinner size={16} /> : ai.reachable ? <span className="st-ok">Online</span> : <span className="st-warn">Offline</span>} />
            <div className="st-field-row">
              <Button variant="tinted" size="medium" loading={busy === 'ai'} disabled={!online || !ai || ai.run.running} leading={<Icon name="Sparkles" size={18} />}
                onClick={() => run('ai', () => api.ai.run(), 'Elaborazione avviata')}>Esegui ora</Button>
            </div>
          </Section>
        </>
      )}
      {sync.hasPending && <div className="st-pad"><Badge tone="warning">{sync.pendingCount} operazioni in attesa</Badge></div>}
    </SubPage>
  );
}
