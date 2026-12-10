import { friendlyError } from '@/app/sheets/SyncSheet';
import { createElement, useMemo, useState } from 'react';
import { Section, Row, Button, Chip, SearchField, Badge, Spinner, EmptyState, InlineError, Icon } from '@/ui';
import { Sheet, presentSheet, useSheetControls, toast, haptic, actionSheet, confirm, useOnline } from '@/app';
import { api } from '@/lib/api';
import { SubPage, Tile, useLoad, LoadState } from './shared';
import { errMsg, fmtDate, ago, type BankStatus, type BankSession, type Aspsp } from './api';

const COUNTRIES = ['IT', 'LT', 'DE', 'FR', 'ES', 'NL', 'IE', 'BE'];
const DAY = 86400000;

function consent(s: BankSession): { label: string; tone: 'neutral' | 'warning' | 'negative' | 'positive' } {
  if (s.status !== 'active') return { label: 'Non attiva', tone: 'negative' };
  if (!s.valid_until) return { label: 'Attiva', tone: 'positive' };
  const left = Math.ceil((new Date(s.valid_until).getTime() - Date.now()) / DAY);
  if (left < 0) return { label: 'Scaduta', tone: 'negative' };
  if (left <= 14) return { label: `Scade tra ${left} g`, tone: 'warning' };
  return { label: 'Attiva', tone: 'positive' };
}

function BankConnectSheet({ suggested }: { suggested: BankStatus['suggestedBanks'] }) {
  const { dismiss } = useSheetControls();
  const [country, setCountry] = useState('IT');
  const [q, setQ] = useState('');
  const [list, setList] = useState<Aspsp[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linking, setLinking] = useState<string | null>(null);

  const load = async (c: string) => {
    setCountry(c); setLoading(true); setError(null); setList(null);
    try { const { data } = await api.banking.listAspsps(c); setList(data.aspsps ?? []); }
    catch (e) { setError(errMsg(e, 'Elenco banche non disponibile')); }
    setLoading(false);
  };
  const shown = useMemo(() => (list ?? []).filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 80), [list, q]);

  const link = async (name: string, c: string) => {
    if (!(await confirm({ title: `Collegare ${name}?`, message: 'Verrai portato sul sito della banca per autorizzare l\'accesso in sola lettura (valido circa 170 giorni).', confirmLabel: 'Continua' }))) return;
    setLinking(name); haptic('medium');
    try {
      const { data } = await api.banking.startAuth({ aspspName: name, country: c });
      if (!data.url) throw new Error('URL di autorizzazione mancante');
      window.location.href = data.url;
    } catch (e) { haptic('error'); toast.error(errMsg(e, 'Impossibile avviare il collegamento')); setLinking(null); }
  };

  return (
    <Sheet detent="large" title="Collega banca" trailing={<button className="nv-textbtn is-bold" onClick={dismiss}>Fine</button>}>
      <Section title="Suggerite">
        {suggested.map((b) => (
          <Row key={b.name} leading={<Tile icon="Landmark" color="indigo" />} title={b.label} value={b.country} accessory={linking === b.name ? <Spinner size={18} /> : 'chevron'} disabled={!!linking} onClick={() => link(b.name, b.country)} />
        ))}
      </Section>
      <Section title="Cerca altra banca" list={false}>
        <div className="st-sheet-pad">
          <div className="st-chips" role="group" aria-label="Paese">
            {COUNTRIES.map((c) => <Chip key={c} selected={country === c && list !== null} onClick={() => load(c)}>{c}</Chip>)}
          </div>
          {list && <SearchField value={q} onChange={setQ} placeholder={`Cerca in ${country}`} aria-label="Cerca banca" />}
          {loading && <div style={{ display: 'grid', placeItems: 'center', padding: 16 }}><Spinner /></div>}
          {error && <InlineError>{error}</InlineError>}
          {!list && !loading && !error && <p className="t-footnote t-label-2">Scegli un paese per vedere le banche disponibili.</p>}
        </div>
        {list && (shown.length ? shown.map((b) => (
          <Row key={`${b.country}-${b.name}`} title={b.name} value={b.country} accessory="chevron" disabled={!!linking} onClick={() => link(b.name, b.country || country)} />
        )) : <p className="t-footnote t-label-2 st-sheet-pad">Nessuna banca trovata.</p>)}
      </Section>
    </Sheet>
  );
}
export const openBankConnect = (suggested: BankStatus['suggestedBanks']) => presentSheet(createElement(BankConnectSheet, { suggested }));

export default function Banks() {
  const online = useOnline();
  const { data, error, loading, reload } = useLoad(async () => (await api.banking.getStatus()).data as BankStatus);
  const [syncing, setSyncing] = useState(false);

  const onSession = async (s: BankSession) => {
    const id = await actionSheet({
      title: s.aspsp_name,
      message: s.last_sync_error ? `Ultimo errore: ${friendlyError(s.last_sync_error)}` : undefined,
      actions: [
        { id: 'renew', label: 'Rinnova consenso', icon: <Icon name="RefreshCw" size={18} /> },
        { id: 'del', label: 'Elimina collegamento', icon: <Icon name="Trash2" size={18} />, destructive: true },
      ],
    });
    if (id === 'renew') openBankConnect([{ name: s.aspsp_name, country: s.aspsp_country, label: s.aspsp_name }]);
    if (id === 'del' && (await confirm({ title: `Eliminare ${s.aspsp_name}?`, message: 'I movimenti già importati restano. Per tornare a sincronizzare dovrai ricollegare la banca.', confirmLabel: 'Elimina', destructive: true }))) {
      try { await api.banking.deleteSession(s.id); haptic('success'); toast.success('Collegamento eliminato'); await reload(); }
      catch (e) { haptic('error'); toast.error(errMsg(e)); }
    }
  };

  // Manual sync is protected by a confirmation; the screen never triggers it on its own.
  const manualSync = async () => {
    if (!(await confirm({ title: 'Sincronizzare ora?', message: 'Scarica gli ultimi 30 giorni di movimenti dalle banche collegate. Le banche limitano il numero di richieste giornaliere.', confirmLabel: 'Sincronizza' }))) return;
    setSyncing(true);
    try {
      const { data: r } = await api.banking.sync({ lookbackDays: 30, createNew: true, linkExisting: true, sendPush: false });
      haptic('success'); toast.success(`${r.created || 0} nuovi, ${r.linked || 0} collegati`);
      await reload();
    } catch (e) { haptic('error'); toast.error(errMsg(e, 'Sincronizzazione fallita')); }
    setSyncing(false);
  };

  return (
    <SubPage title="Banche" onRefresh={reload}>
      <LoadState loading={loading} error={data ? null : error} onRetry={reload} />
      {data && (
        <>
          {data.sessions.length === 0 ? (
            <EmptyState icon="Landmark" title="Nessuna banca collegata" message="Collega un conto con Enable Banking (sola lettura) per importare i movimenti." />
          ) : (
            <Section title="Collegamenti" footer="Tocca un collegamento per rinnovare il consenso o eliminarlo.">
              {data.sessions.map((s) => {
                const c = consent(s);
                return (
                  <Row key={s.id} leading={<Tile icon="Landmark" color="indigo" />} title={s.aspsp_name}
                    subtitle={<>
                      {s.valid_until ? `Fino al ${fmtDate(s.valid_until)}` : 'Senza scadenza'} · {s.accounts.length} {s.accounts.length === 1 ? 'conto' : 'conti'}
                      <br />Ultima sync {ago(s.last_sync_at)}{s.last_sync_error ? ' · errore' : ''}
                    </>}
                    value={<Badge tone={c.tone}>{c.label}</Badge>} accessory="chevron" onClick={() => onSession(s)} />
                );
              })}
            </Section>
          )}
          {error && <div className="st-pad"><InlineError>{error}</InlineError></div>}
          <Section>
            <Row leading={<Tile icon="Plus" color="blue" />} title="Collega nuova banca" accessory="chevron" disabled={!online} onClick={() => openBankConnect(data.suggestedBanks)} />
          </Section>
          <Section title="Sincronizzazione manuale" footer="La sincronizzazione automatica gira in background. Usa questo pulsante solo se serve davvero.">
            <div className="st-field-row">
              <Button variant="tinted" size="medium" loading={syncing} disabled={!online || data.sessions.length === 0}
                leading={<Icon name="RefreshCw" size={18} />} onClick={manualSync}>Sincronizza ora</Button>
            </div>
          </Section>
        </>
      )}
    </SubPage>
  );
}
