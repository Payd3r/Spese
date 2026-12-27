import './wealth.css';
import { useMemo, useState } from 'react';
import { useIsDesktop, useNav, useOnline, useScreenActive, toast, haptic } from '@/app';
import {
  Page, NavBar, Section, Row, Button, IconButton, IconTile, Segmented, Money, Delta, LineChart, DonutChart, Skeleton, SkeletonRows,
  EmptyState, Banner, Badge, formatMoney, formatDate, formatNumber, formatPercent,
} from '@/ui';
import { api } from '@/lib/api';
import {
  useOverview, useHistory, useWealthAccounts, useWealthSettings, useInvalidateWealth, num, type Holding, type HistoryPoint, type Overview,
} from './data';
import { openHolding } from './HoldingSheet';
import { MetricInfo } from '@/features/metrics/MetricInfo';
import { seriesDelta, withLivePoint } from '@/features/metrics/calc';
import { openWealthSettings } from './SettingsSheet';

type Range = '1M' | '3M' | '6M' | '1A' | 'ALL';
const RANGE_DAYS: Record<Range, number> = { '1M': 30, '3M': 90, '6M': 180, '1A': 365, ALL: 36500 };
const RANGES = (['1M', '3M', '6M', '1A', 'ALL'] as Range[]).map((r) => ({ value: r, label: r === 'ALL' ? 'Tutto' : r }));

function sliceRange<T extends { date: string }>(h: T[], range: Range): T[] {
  if (range === 'ALL' || !h.length) return h;
  const from = Date.now() - RANGE_DAYS[range] * 86400_000;
  const out = h.filter((p) => new Date(p.date).getTime() >= from);
  return out.length >= 2 ? out : h.slice(-2);
}

function Hero({ data, history, loadingHistory }: { data: Overview; history: HistoryPoint[]; loadingHistory: boolean }) {
  const [picked, setRange] = useState<Range>('3M');
  const cur = data.currency || 'EUR';
  // l'ultimo punto è il valore live mostrato in alto (gli snapshot sono 1 al giorno): numero e grafico coincidono
  const live = useMemo(() => withLivePoint(history, (date) => ({ date, netWorth: data.netWorth }) as HistoryPoint), [history, data.netWorth]);
  // only offer windows that are shorter than the recorded history (otherwise every pill shows the same chart)
  const histDays = live.length ? Math.round((Date.now() - new Date(live[0].date).getTime()) / 864e5) : 0;
  const ranges = useMemo(() => RANGES.filter((r) => r.value === 'ALL' || RANGE_DAYS[r.value as Range] < histDays), [histDays]);
  const range: Range = ranges.some((r) => r.value === picked) ? picked : (ranges.length > 1 ? (ranges[ranges.length - 2].value as Range) : 'ALL');
  const pts = useMemo(() => sliceRange(live, range), [live, range]);
  const values = useMemo(() => pts.map((p) => p.netWorth), [pts]);
  const labels = useMemo(() => pts.map((p) => formatDate(p.date, { day: 'numeric', month: 'short', year: 'numeric' })), [pts]);
  const fmt = useMemo(() => (v: number) => formatMoney(v, { currency: cur, trim: true }), [cur]);
  const first = values[0], last = values[values.length - 1];
  const span = seriesDelta(pts.map((p) => ({ date: p.date, value: p.netWorth })));
  const prevDay = seriesDelta(pts.slice(-2).map((p) => ({ date: p.date, value: p.netWorth })));
  // se lo storico copre meno dell'intervallo scelto lo diciamo (es. «in 4 giorni», non «in 3M»)
  const spanLabel = !span ? '' : range === 'ALL' || span.days < RANGE_DAYS[range] * 0.9 ? `in ${span.days} ${span.days === 1 ? 'giorno' : 'giorni'}` : `in ${range}`;

  return (
    <>
      <section className="wl-hero" aria-label="Patrimonio netto">
        <div className="wl-hero-head">
          <span className="t-footnote t-label-2 wl-hero-title">Patrimonio netto</span>
          <MetricInfo metric="netWorth" />
        </div>
        <Money hero value={data.netWorth} currency={cur} />
        {span && (
          <div className="wl-deltas">
            {prevDay && prevDay.days > 0 && <span><Delta value={prevDay.delta} mode="money" currency={cur} /> <span className="t-footnote t-label-2">{prevDay.days === 1 ? 'rispetto a ieri' : `in ${prevDay.days} giorni`}</span></span>}
            <span><Delta value={span.delta} mode="money" currency={cur} />{span.pct != null && <> <Delta value={span.pct} /></>} <span className="t-footnote t-label-2">{spanLabel}</span></span>
          </div>
        )}
      </section>
      <div className="wl-chart">
        {loadingHistory ? <Skeleton height={176} radius={14} />
          : values.length < 2 ? (
            <p className="t-footnote t-label-2" style={{ textAlign: 'center', padding: '28px 0' }}>Dati insufficienti per il grafico.</p>
          ) : <LineChart values={values} labels={labels} height={150} format={fmt} aria-label={`Andamento del patrimonio netto, da ${fmt(first)} a ${fmt(last)}`} />}
      </div>
      {ranges.length > 1 && (
        <div className="wl-range">
          <Segmented value={range} onChange={(v) => setRange(v as Range)} options={ranges} aria-label="Intervallo del grafico" />
        </div>
      )}
    </>
  );
}

const LABEL = { color: 'var(--label)' } as const;

function HoldingRow({ h }: { h: Holding }) {
  return (
    <Row
      leading={<IconTile icon="TrendingUp" color={h.pnl >= 0 ? 'green' : 'red'} />}
      title={h.ticker}
      subtitle={`${formatNumber(h.quantity, 2)} quote · ${h.lastPrice != null ? formatMoney(h.lastPrice) : 'prezzo n/d'}${h.quantityConfirmed ? '' : ' · stima'}`}
      accessory="chevron"
      onClick={() => openHolding(h)}
      aria-label={`${h.name}, ${formatMoney(h.value)}, profitto o perdita ${formatMoney(h.pnl, { sign: 'always' })}, ${formatPercent(h.pnlPct / 100, 1, true)}`}
      value={
        <span className="wl-val">
          <Money value={h.value} style={LABEL} />
          <Delta value={h.pnlPct / 100} />
        </span>
      }
    />
  );
}

export default function Wealth() {
  const nav = useNav();
  const isDesktop = useIsDesktop();
  const online = useOnline();
  const active = useScreenActive();
  const invalidate = useInvalidateWealth();
  const overview = useOverview();
  const history = useHistory();
  const accounts = useWealthAccounts();
  const settings = useWealthSettings();
  const [syncing, setSyncing] = useState(false);

  const data = overview.data;
  const cur = data?.currency || 'EUR';
  const liquidity = (accounts.data ?? []).filter((a) => a.kind === 'liquidity');

  const refresh = async () => { await Promise.allSettled([overview.refetch(), history.refetch(), accounts.refetch(), settings.refetch()]); };

  const sync = async () => {
    if (syncing) return;
    if (!online) { toast('Sei offline', { kind: 'offline' }); return; }
    setSyncing(true); haptic('light');
    try {
      const r = await api.wealth.sync();
      const errs = r.data?.prices?.errors?.length ?? 0;
      haptic('success');
      if (errs) toast(`Sincronizzato, ${errs} prezzi non aggiornati`); else toast.success('Prezzi e Kraken aggiornati');
      await invalidate();
    } catch { haptic('error'); toast.error('Sincronizzazione non riuscita'); } finally { setSyncing(false); }
  };

  const composition = data ? [
    { label: 'Liquidità', value: Math.max(0, data.liquidity) },
    { label: 'Investimenti', value: Math.max(0, data.fineco.value) },
    { label: 'Crypto', value: Math.max(0, data.kraken.value) },
    { label: 'Crediti', value: Math.max(0, data.receivables) },
  ] : [];
  const failed = overview.isError && !data;

  return (
    <Page onRefresh={active ? refresh : undefined} aria-label="Patrimonio">
      <NavBar title="Patrimonio" trailing={
        <div className="wl-nav-trail">
          {isDesktop && (
            <IconButton variant="plain" style={{ color: 'var(--label-2)' }} icon="Settings" label="Impostazioni patrimonio"
              onClick={() => (settings.data ? openWealthSettings(settings.data) : toast('Impostazioni non disponibili'))} />
          )}
          <IconButton variant="plain" style={{ color: "var(--label-2)" }} icon="RefreshCw" label="Aggiorna prezzi e Kraken" disabled={syncing} aria-busy={syncing} onClick={sync} className={syncing ? 'is-spinning' : undefined} />
        </div>
      } />
      {!online && data && <Banner className="wl-banner" tone="warning" title="Sei offline" />}
      {overview.isError && data && online && <Banner className="wl-banner" tone="warning" title="Dati non aggiornati" />}

      {overview.isLoading ? (
        <div className="wl-skel" aria-busy="true" aria-label="Caricamento patrimonio">
          <Skeleton width={120} height={14} /><Skeleton width={260} height={52} radius={12} /><Skeleton height={150} radius={14} /><Skeleton height={32} radius={9} />
          <div className="ui-list"><SkeletonRows count={4} /></div>
        </div>
      ) : failed ? (
        <EmptyState icon="WifiOff" title="Patrimonio non disponibile" message={online ? undefined : 'Nessun dato salvato.'}
          action={<Button variant="tinted" size="medium" onClick={() => overview.refetch()}>Riprova</Button>} />
      ) : data && (
        <>
          <div className="wl-grid-top">
            <div className="wl-hero-card">
              <Hero data={data} history={history.data ?? []} loadingHistory={history.isLoading} />
            </div>

            <Section title="Composizione" list={false} className="wl-comp-sec">
              <div className="ui-card is-padded wl-donut">
                {composition.some((s) => s.value > 0) ? (
                  <DonutChart slices={composition} legend format={(v) => formatMoney(v, { currency: cur, trim: true })} size={150}>
                    <div className="wl-donut-c"><span className="t-caption t-label-2">Totale</span><Money value={data.netWorth} currency={cur} trim className="t-headline" /></div>
                  </DonutChart>
                ) : <span className="t-subhead t-label-2">Nessun dato</span>}
              </div>
            </Section>
          </div>

          <div className="wl-grid-bot">
            <div className="wl-col-main">
              <Section title="Investimenti" action={<MetricInfo metric="investments" />}>
                {data.holdings.length === 0
                  ? <Row title="Nessuna posizione" />
                  : data.holdings.map((h) => <HoldingRow key={h.id} h={h} />)}
                {data.holdings.length > 0 && <Row title="ETF" value={<Money value={data.fineco.etfValue} currency={cur} style={LABEL} />} />}
                {(data.fineco.cashResidual > 0 || data.fineco.unallocated > 0) && (
                  <Row title="Liquidità residua e non allocato" value={<Money value={data.fineco.cashResidual + data.fineco.unallocated} currency={cur} style={LABEL} />} />
                )}
                <Row title="Totale investimenti" value={<Money value={data.fineco.value} currency={cur} style={LABEL} />} subtitle={`Versato ${formatMoney(data.fineco.netInvested, { currency: cur, trim: true })}`}>
                  <span className="t-footnote">
                    {data.fineco.netInvested > 0 && <Delta value={data.fineco.pnl / data.fineco.netInvested} />} <Money value={data.fineco.pnl} currency={cur} sign="always" colored className="t-footnote" />
                  </span>
                </Row>
              </Section>
            </div>

            <div className="wl-col-side">
              <Section title="Conti di liquidità" action={<MetricInfo metric="liquidity" />}>
                {accounts.isLoading ? <SkeletonRows count={2} />
                  : liquidity.length === 0 ? <Row title="Nessun conto" />
                  : liquidity.map((a) => (
                    <Row key={a.id} leading={<IconTile icon={a.icon || 'Landmark'} seed={a.name} />} title={a.name} accessory="chevron"
                      value={<Money value={a.balance} currency={a.currency} style={LABEL} />} onClick={() => nav.push(`/wealth/account/${a.id}`)} />
                  ))}
                <Row title="Totale liquidità" value={<Money value={data.liquidity} currency={cur} style={LABEL} />} />
              </Section>

              {data.receivables > 0 && (
                <Section title="Prestiti da riavere">
                  <Row leading={<IconTile icon="HandCoins" color="orange" />} title="Da riavere" accessory="chevron"
                    value={<Money value={data.receivables} currency={cur} style={LABEL} />} onClick={() => nav.push('/more/loans')} />
                </Section>
              )}

              <Section title="Kraken" list={false}>
                <div className="ui-card">
                  {data.krakenConfigured ? (
                    <>
                      <div className="wl-kraken" style={{ paddingTop: 14 }}>
                        <div><span className="t-caption t-label-2">Equity</span><Money value={data.kraken.value} currency={cur} trim className="t-headline" /></div>
                        <div><span className="t-caption t-label-2">Versato</span><Money value={data.kraken.netDeposits} currency={cur} trim className="t-headline" /></div>
                        <div><span className="t-caption t-label-2">P/L</span><Money value={data.kraken.pnl} currency={cur} trim sign="always" colored className="t-headline" /></div>
                      </div>
                      <div className="wl-stat">
                        <span className="t-footnote t-label-2">Fonte: {data.kraken.source.startsWith('error') ? 'errore, ultimo snapshot' : data.kraken.source === 'live' ? 'diretta' : data.kraken.source === 'last_snapshot' ? 'ultimo snapshot' : 'n/d'}</span>
                        <Button variant="tinted" size="small" loading={syncing} disabled={!online} onClick={sync}>Sincronizza</Button>
                      </div>
                    </>
                  ) : (
                    <div className="wl-stat"><span className="t-subhead t-label-2">Chiavi API non configurate</span><Badge>Non attivo</Badge></div>
                  )}
                </div>
              </Section>

              {!isDesktop && (
                <Section title="Impostazioni">
                  <Row leading={<IconTile icon="Settings" color="gray" />} title="Impostazioni patrimonio" accessory="chevron"
                    onClick={() => (settings.data ? openWealthSettings(settings.data) : toast('Impostazioni non disponibili'))} />
                </Section>
              )}
            </div>
          </div>
        </>
      )}
    </Page>
  );
}
