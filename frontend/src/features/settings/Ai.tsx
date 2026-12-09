import { useState } from 'react';
import { Section, Row, Button, DateField, TextField, Badge, Icon, InlineError } from '@/ui';
import { toast, haptic, confirm, useOnline } from '@/app';
import { api } from '@/lib/api';
import { SubPage, Tile, useLoad, LoadState } from './shared';
import { ago, errMsg, type AiStatus } from './api';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const LABELS: Record<string, string> = { pending: 'Da fare', completed: 'Completati', failed: 'Falliti', skipped: 'Saltati' };

export default function Ai() {
  const online = useOnline();
  const [from, setFrom] = useState(iso(new Date(Date.now() - 90 * 86400000)));
  const [to, setTo] = useState(iso(new Date()));
  const [lookback, setLookback] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);

  const { data, error, loading, reload } = useLoad(async () => {
    const [s, w] = await Promise.all([api.ai.status(), api.wealth.getSettings()]);
    return { s: s.data as AiStatus, lookback: String(w.data.ai_lookback_days ?? 30) };
  }, { poll: (d) => (d?.s.run.running ? 3000 : false) });

  const s = data?.s;
  const running = !!s?.run.running;
  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key); setFormErr(null); haptic('light');
    try { await fn(); haptic('success'); toast.success(ok); setTimeout(() => { void reload(); }, 600); } catch (e) { haptic('error'); setFormErr(errMsg(e)); }
    setBusy(null);
  };
  const reprocess = async () => {
    if (!(await confirm({ title: 'Riprocessare lo storico?', message: `Tag e categoria dei movimenti bancari non ancora confermati dal ${from} al ${to} verranno riassegnati dall'AI.`, confirmLabel: 'Riprocessa' }))) return;
    await act('re', () => api.ai.reprocess(from, to), 'Riprocessamento avviato');
  };
  const lb = lookback ?? data?.lookback ?? '30';

  return (
    <SubPage title="Intelligenza artificiale" onRefresh={reload}>
      <LoadState loading={loading} error={data ? null : error} onRetry={reload} />
      {s && (
        <>
          <Section title="Stato" footer="Il worker gira automaticamente alle 12:30 e alle 19:30.">
            <Row leading={<Tile icon="Bot" color="purple" />} title="Modello" subtitle={s.model} value={<span className={s.reachable ? 'st-ok' : 'st-err'}>{s.reachable ? 'Online' : 'Non raggiungibile'}</span>} />
            <Row title="Elaborazione" value={running ? `${s.run.done + s.run.failed}/${s.run.total}` : `Ultima ${ago(s.run.finishedAt)}`} />
            {Object.keys(LABELS).map((k) => <Row key={k} title={LABELS[k]} value={s.counts[k] ?? 0} />)}
          </Section>
          <div className="st-pad">
            {formErr && <InlineError>{formErr}</InlineError>}
            {running && <Badge tone="warning">Elaborazione in corso</Badge>}
            <Button loading={busy === 'run'} disabled={!online || running} leading={<Icon name="Sparkles" size={18} />} onClick={() => act('run', () => api.ai.run(), 'Elaborazione avviata')}>Esegui AI ora</Button>
          </div>

          <Section title="Riprocessa intervallo" footer="Solo movimenti bancari non ancora confermati da te.">
            <DateField label="Dal" value={from} max={to} onChange={setFrom} />
            <DateField label="Al" value={to} min={from} onChange={setTo} />
            <div className="st-field-row">
              <Button variant="tinted" size="medium" loading={busy === 're'} disabled={!online || running} onClick={reprocess}>Riprocessa intervallo</Button>
            </div>
          </Section>

          <Section title="Parametri" footer="Giorni analizzati dall'elaborazione automatica.">
            <div className="st-field-row">
              <TextField label="Finestra automatica (giorni)" value={lb} onChange={setLookback} inputMode="numeric" enterKeyHint="done" />
              <Button variant="tinted" size="medium" loading={busy === 'lb'} disabled={!online || lb === data?.lookback || !/^\d+$/.test(lb)}
                onClick={() => act('lb', () => api.wealth.updateSettings({ ai_lookback_days: Number(lb) }), 'Salvato')}>Salva</Button>
            </div>
          </Section>
        </>
      )}
    </SubPage>
  );
}
