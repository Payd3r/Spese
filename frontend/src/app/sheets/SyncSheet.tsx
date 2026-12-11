import { createElement, useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { RefreshCw, WifiOff, Trash2 } from 'lucide-react';
import { Sheet } from '@/native/sheet/Sheet';
import { presentSheet } from '@/native/sheet/store';
import { confirmDestructive } from '@/native/overlays';
import { toast } from '@/native/toast';
import { haptic } from '@/native/haptics';
import { useSync } from '@/contexts/SyncContext';
import { db } from '@/lib/db';
import { api } from '@/lib/api';

interface QItem { id: string; kind: string; label: string; detail?: string; remove: () => Promise<unknown> }


/** Maps raw backend/network error codes to readable Italian messages. */
export function friendlyError(raw?: string | null): string {
  if (!raw) return '';
  const r = String(raw);
  const map: [RegExp, string][] = [
    [/AMBIGUOUS_LOCAL_MATCH/i, 'Più movimenti simili: serve una verifica manuale'],
    [/ECONNABORTED|ETIMEDOUT|timeout/i, 'Tempo scaduto: il servizio non ha risposto'],
    [/ENOTFOUND|ECONNREFUSED|ECONNRESET|Network ?Error/i, 'Servizio non raggiungibile'],
    [/401|unauthori[sz]ed|EXPIRED|expired/i, 'Autorizzazione scaduta: ricollega la banca'],
    [/429|rate/i, 'Troppe richieste: riprova più tardi'],
    [/5\d\d|internal/i, 'Errore del servizio: riprova più tardi'],
  ];
  for (const [re, msg] of map) if (re.test(r)) return msg;
  return /^[A-Z0-9_]{4,}$/.test(r) ? 'Sincronizzazione non riuscita' : r;
}
const eur = (n: number, c = 'EUR') => { try { return new Intl.NumberFormat('it-IT', { style: 'currency', currency: c, useGrouping: 'always' as unknown as boolean }).format(n); } catch { return String(n); } };
const ENT: Record<string, string> = { transaction: 'movimento', account: 'conto', category: 'categoria', transfer: 'giroconto' };
const LOAN: Record<string, string> = { create: 'Nuovo prestito', repayment: 'Rientro prestito', close: 'Chiusura prestito', delete: 'Eliminazione prestito' };

function useQueue(): QItem[] | undefined {
  return useLiveQuery(async () => {
    const [tx, up, del, tr, ln] = await Promise.all([
      db.pendingTransactions.toArray(), db.pendingUpdates.toArray(), db.pendingDeletes.toArray(),
      db.pendingTransfers.toArray(), db.pendingLoanOperations.toArray(),
    ]);
    const items: QItem[] = [
      ...tx.map((t) => ({ id: t.tempId, kind: 'Nuovo movimento', label: t.title || 'Senza titolo', detail: `${t.type === 'income' ? '+' : '−'}${eur(t.amount, t.currency || 'EUR')}`, remove: () => db.pendingTransactions.delete(t.tempId) })),
      ...up.map((u) => ({ id: u.id, kind: `Modifica ${ENT[u.entity] ?? u.entity}`, label: `#${u.entityId}`, remove: () => db.pendingUpdates.delete(u.id) })),
      ...del.map((d) => ({ id: d.id, kind: `Elimina ${ENT[d.entity] ?? d.entity}`, label: `#${d.entityId}`, remove: () => db.pendingDeletes.delete(d.id) })),
      ...tr.map((t) => ({ id: t.id, kind: 'Giroconto', label: t.note || 'Giroconto', detail: eur(t.amount, t.currency || 'EUR'), remove: () => db.pendingTransfers.delete(t.id) })),
      ...ln.map((l) => ({ id: l.id, kind: LOAN[l.type] ?? 'Prestito', label: l.loanId ? `#${l.loanId}` : 'Prestito', remove: () => db.pendingLoanOperations.delete(l.id) })),
    ];
    return items;
  }, []);
}

interface Remote {
  banks?: { name: string; at?: string | null; error?: string | null }[];
  ai?: { running: boolean; reachable?: boolean; done?: number; total?: number; finishedAt?: string | null } | null;
  kraken?: boolean;
}
const ago = (iso?: string | null) => {
  if (!iso) return 'mai';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'ora'; if (m < 60) return `${m} min fa`; if (m < 1440) return `${Math.round(m / 60)} h fa`;
  return `${Math.round(m / 1440)} g fa`;
};

function SyncSheet() {
  const sync = useSync();
  const queue = useQueue();
  const [remote, setRemote] = useState<Remote>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sync.isFullyOnline) return;
    const [b, a, w] = await Promise.allSettled([api.banking.getStatus(), api.ai.status(), api.wealth.overview()]);
    setRemote({
      banks: b.status === 'fulfilled' ? (b.value.data.sessions ?? []).map((s: any) => ({ name: s.aspsp_name, at: s.last_sync_at, error: s.last_sync_error })) : undefined,
      ai: a.status === 'fulfilled' ? { running: !!a.value.data.run?.running, reachable: a.value.data.reachable, done: a.value.data.run?.done, total: a.value.data.run?.total, finishedAt: a.value.data.run?.finishedAt } : null,
      kraken: w.status === 'fulfilled' ? !!w.value.data.krakenConfigured : undefined,
    });
  }, [sync.isFullyOnline]);
  useEffect(() => { load(); }, [load]);

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key); haptic('light');
    try { await fn(); toast.success(ok); await load(); } catch (e: any) { toast.error(e?.response?.data?.error || e?.message || 'Errore'); }
    setBusy(null);
  };
  const n = queue?.length ?? 0;
  const failed = sync.lastSyncResult && !sync.lastSyncResult.success ? sync.lastSyncResult : null;

  return (
    <Sheet detent="large" title="Sincronizzazioni">
      <div className="nv-group-title">Stato</div>
      <div className="nv-group">
        <div className="nv-row"><div className="nv-row-main t-body">Connessione</div>
          <div className={`nv-row-val ${sync.isFullyOnline ? 'nv-ok' : 'nv-warn'}`}>{sync.isFullyOnline ? 'Online' : sync.isOnline ? 'Server non raggiungibile' : 'Offline'}</div></div>
        <div className="nv-row"><div className="nv-row-main t-body">Operazioni in coda</div><div className="nv-row-val">{n}</div></div>
      </div>

      <div className="nv-group-title">Coda offline</div>
      {n === 0 ? (
        <div className="nv-group"><div className="nv-row t-subhead nv-muted">Tutto sincronizzato.</div></div>
      ) : (
        <div className="nv-group">
          {queue!.map((q) => (
            <div className="nv-row" key={q.id}>
              <div className="nv-row-main"><div className="t-body">{q.label}</div><div className="t-footnote nv-muted">{q.kind}</div></div>
              {q.detail && <div className="nv-row-val t-subhead">{q.detail}</div>}
              <button className="nv-textbtn nv-err" aria-label={`Scarta ${q.label}`} onClick={async () => { if (await confirmDestructive({ title: 'Scartare questa operazione?', message: 'Non verrà mai inviata al server.', label: 'Scarta' })) { await q.remove(); haptic('light'); } }}><Trash2 size={18} /></button>
            </div>
          ))}
        </div>
      )}
      {failed && (
        <div className="nv-group"><div className="nv-row t-footnote nv-err" style={{ whiteSpace: 'normal' }}>
          {failed.failed} operazioni fallite{failed.errors[0] ? `: ${friendlyError(failed.errors[0])}` : ''}
        </div></div>
      )}
      <div className="nv-pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <button className="nv-btn" disabled={!n || !sync.isFullyOnline || sync.isSyncing} onClick={() => sync.triggerSync()}>
          {sync.isSyncing ? <RefreshCw size={18} className="is-spinning" /> : <RefreshCw size={18} />} {sync.isSyncing ? 'Sincronizzazione…' : 'Riprova ora'}
        </button>
        {n > 0 && (
          <button className="nv-btn is-plain" style={{ color: 'var(--negative)' }} onClick={async () => {
            if (await confirmDestructive({ title: `Scartare ${n} operazioni?`, label: 'Scarta tutto' })) {
              await Promise.all(queue!.map((q) => q.remove())); haptic('light');
            }
          }}>Scarta tutto</button>
        )}
      </div>

      <div className="nv-group-title">Servizi</div>
      <div className="nv-group">
        {!sync.isFullyOnline && <div className="nv-row t-subhead nv-muted"><WifiOff size={16} />&nbsp;Disponibile online</div>}
        {remote.banks?.map((b) => (
          <div className="nv-row" key={b.name}>
            <div className="nv-row-main"><div className="t-body">{b.name}</div>{b.error && <div className="t-footnote nv-err">{friendlyError(b.error)}</div>}</div>
            <div className="nv-row-val t-subhead">{ago(b.at)}</div>
          </div>
        ))}
        {remote.banks && remote.banks.length === 0 && <div className="nv-row t-subhead nv-muted">Nessuna banca collegata</div>}
        {remote.ai && (
          <div className="nv-row">
            <div className="nv-row-main"><div className="t-body">Intelligenza artificiale</div>
              <div className="t-footnote nv-muted">{remote.ai.running ? `In corso ${remote.ai.done ?? 0}/${remote.ai.total ?? 0}` : remote.ai.reachable === false ? 'Modello non raggiungibile' : `Ultima esecuzione ${ago(remote.ai.finishedAt)}`}</div></div>
            <button className="nv-btn is-small is-tinted" disabled={busy === 'ai' || remote.ai.running} onClick={() => run('ai', () => api.ai.run(), 'Elaborazione avviata')}>Esegui</button>
          </div>
        )}
        {remote.kraken !== undefined && (
          <div className="nv-row">
            <div className="nv-row-main"><div className="t-body">Kraken e prezzi</div><div className="t-footnote nv-muted">{remote.kraken ? 'Collegato' : 'Non configurato'}</div></div>
            <button className="nv-btn is-small is-tinted" disabled={busy === 'w' || !remote.kraken} onClick={() => run('w', () => api.wealth.sync(), 'Patrimonio aggiornato')}>Aggiorna</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function openSyncSheet() { return presentSheet(createElement(SyncSheet)); }
