import { useState } from 'react';
import { SyncIndicator, useNav, useOnline, useLongPressMenu, confirmDestructive, copyText, toast, haptic } from '@/app';
import type { ActionItem } from '@/native/overlays';
import {
  Page, NavBar, Section, Row, Card, Segmented, Money, Delta, Sparkline, Ring, IconTile, Icon, Banner, Button,
  EmptyState, InlineError, Skeleton, SkeletonRows, ProgressBar, formatMoney, formatPercent, formatDayRelative, formatDate, categoryToken,
} from '@/ui';
import { api } from '@/lib/api';
import {
  type Period, type TodayTx, useAccounts, useActiveLoans, useSummary, useForecast, useInvalidateMoney,
  useLiquidity, useLiquidityHistory, usePace, useRecent, useRefreshAll, useReviewCount,
} from './data';
import { MetricInfo } from '@/features/metrics/MetricInfo';
import { PERIOD_TITLE, loanDue, paceCopy, periodBounds, seriesDelta, withLivePoint } from '@/features/metrics/calc';
import './today.css';

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: 'day', label: 'Giorno' }, { value: 'week', label: 'Sett.' }, { value: 'month', label: 'Mese' }, { value: 'year', label: 'Anno' },
];

const todayLabel = () => {
  const s = formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function SectionLink({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="t-subhead td-section-link pressable" onClick={onClick}>{label}</button>;
}

/* ---------- Hero ---------- */
function Hero() {
  const nav = useNav();
  const liq = useLiquidity();
  const hist = useLiquidityHistory();
  const value = liq.data?.liquidity;
  const cur = liq.data?.currency ?? 'EUR';
  if (value == null) return liq.isError ? null : <div className="td-hero"><Skeleton height={150} radius={20} /></div>;
  // serie ricostruita dai movimenti; l'ultimo punto è il valore live mostrato sopra, così numero e grafico coincidono
  const series = withLivePoint(hist.data ?? [], date => ({ date, liquidity: value })).map(p => ({ date: p.date, value: p.liquidity }));
  const d = seriesDelta(series);
  return (
    <Card className="td-hero" onClick={() => nav.push('/wealth')} aria-label={`Liquidità ${formatMoney(value, { currency: cur })}. Apri patrimonio`}>
      <div className="td-hero-top">
        <span className="t-subhead t-label-2">Liquidità <MetricInfo metric="liquidity" /></span>
        <Money value={value} currency={cur} hero />
        {d && (
          <span className="td-hero-delta">
            <Delta value={d.delta} mode="money" currency={cur} />
            <span className="t-footnote t-label-2">{d.days === 1 ? 'rispetto a ieri' : `negli ultimi ${d.days} giorni`}</span>
          </span>
        )}
      </div>
      {series.length > 1 && <div className="td-hero-spark"><Sparkline values={series.map(p => p.value)} height={56} aria-label="Andamento liquidità, ultimi 30 giorni" /></div>}
    </Card>
  );
}

/* ---------- Questo mese ---------- */
function MonthBlock({ period, onPeriod }: { period: Period; onPeriod: (p: Period) => void }) {
  const sum = useSummary(period);
  const pace = usePace();
  const forecast = useForecast();
  const t = sum.data?.totals;
  const cur = sum.data?.currency ?? 'EUR';
  const pc = pace.data;
  const range = periodBounds(period).label;
  const pcCopy = pc ? paceCopy(pc) : null;
  return (
    <>
      <div className="td-seg"><Segmented aria-label="Periodo" value={period} onChange={v => { haptic('selection'); onPeriod(v); }} options={PERIODS} /></div>
      <Section title={`${PERIOD_TITLE[period]} · ${range}`} list={false} action={<MetricInfo metric="periodTotals" />}>
        <Card className="td-month" aria-busy={sum.isLoading}>
          {!t ? (sum.isError ? <InlineError>Impossibile caricare le statistiche.</InlineError> : <Skeleton height={64} />) : (
            <div className="td-month-grid">
              <div className="td-stat"><span className="t-caption t-label-2">Spese</span><Money className="t-callout td-num" value={t.expense} currency={cur} sign="never" trim /></div>
              <div className="td-stat"><span className="t-caption t-label-2">Entrate</span><Money className="t-callout td-num" value={t.income} currency={cur} sign="never" trim /></div>
              <div className="td-stat"><span className="t-caption t-label-2">Netto</span><Money className="t-callout td-num" value={t.net} currency={cur} sign="always" colored trim /></div>
            </div>
          )}
          {period === 'month' && pc && pc.ratio != null && pcCopy && (
            <div className="td-pace">
              <Ring value={pc.ratio} size={52} stroke={6} tone="accent" aria-label={`Spesa pari al ${formatPercent(pc.ratio)} della media`}>
                <span className="t-caption2 tabular">{formatPercent(pc.ratio)}</span>
              </Ring>
              <div className="td-pace-txt">
                <span className="t-subhead">Ritmo di spesa · {pcCopy.headline} <MetricInfo metric="paceRing" /></span>
                <span className="t-footnote t-label-2">
                  Fino al giorno {pc.day}: {formatMoney(pc.current, { currency: pc.currency, trim: true })} contro {formatMoney(pc.average, { currency: pc.currency, trim: true })} di media dei mesi precedenti
                </span>
              </div>
            </div>
          )}
          {period === 'month' && forecast.data && (
            <div className="td-pace">
              <IconTile icon="TrendingUp" color="blue" size={36} soft circle />
              <div className="td-pace-txt">
                <span className="t-subhead">Previsione fine mese <MetricInfo metric="forecast" /></span>
                <span className="t-footnote t-label-2">
                  {formatMoney(forecast.data.projected, { currency: forecast.data.currency, trim: true })} di liquidità
                  {forecast.data.remainingRecurring > 0 && <> dopo {formatMoney(forecast.data.remainingRecurring, { currency: forecast.data.currency, trim: true })} di spese ricorrenti</>}
                </span>
              </div>
            </div>
          )}
        </Card>
      </Section>
    </>
  );
}

/* ---------- Da rivedere ---------- */
function ReviewCard() {
  const nav = useNav();
  const { data: n } = useReviewCount();
  if (!n || n <= 0) return null;
  return (
    <Card className="td-review" onClick={() => nav.push('/moves/review')}>
      <IconTile icon="Sparkles" color="orange" size={36} circle />
      <span className="td-review-txt">
        <span className="t-headline">{n === 1 ? '1 movimento da rivedere' : `${n} movimenti da rivedere`}</span>
        <span className="t-footnote t-label-2">Conferma categorie e tag suggeriti</span>
      </span>
      <Icon name="ChevronRight" size={18} strokeWidth={2.5} className="t-label-3" />
    </Card>
  );
}

/* ---------- In arrivo ---------- */
function Upcoming() {
  const nav = useNav();
  const { data } = useForecast();
  const items = data?.upcoming ?? [];
  if (!items.length) return null;
  const today = new Date().getDate();
  const sorted = [...items].sort((a, b) => a.day - b.day).slice(0, 4);
  return (
    <Section title="In arrivo" action={<SectionLink label="Gestisci" onClick={() => nav.push('/more/recurring')} />}>
      {sorted.map(r => {
        const d = r.day - today;
        return <Row key={r.id} leading={<IconTile icon="Repeat" color="indigo" />} title={r.title}
          subtitle={d === 1 ? 'Domani' : `Tra ${d} giorni`}
          value={<Money value={-r.amount} currency={data?.currency} />} onClick={() => nav.push('/more/recurring')} />;
      })}
    </Section>
  );
}

/* ---------- Conti ---------- */
function Accounts() {
  const nav = useNav();
  const { data, isLoading, isError } = useAccounts();
  if (isLoading) return <div className="td-accounts" aria-busy="true">{[0, 1, 2].map(i => <Skeleton key={i} width={156} height={96} radius={20} className="td-acc" />)}</div>;
  if (isError || !data?.length) return null;
  return (
    <section aria-label="Conti">
      <div className="ui-section-head" style={{ margin: '0 var(--page-x)' }}>
        <h2 className="t-footnote ui-section-title">Conti</h2>
        <SectionLink label="Tutti" onClick={() => nav.push('/more/accounts')} />
      </div>
      <div className="td-accounts">
        {data.map(a => (
          <Card key={a.id} className="td-acc" onClick={() => nav.push('/more/accounts')} aria-label={`${a.name}, ${formatMoney(a.balance, { currency: a.currency })}`}>
            <IconTile icon={a.icon || 'Wallet'} color={a.kind === 'investment' ? 'purple' : 'blue'} seed={a.name} />
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span className="t-footnote t-label-2 td-acc-name">{a.name}</span>
              <Money className="t-headline" value={a.balance} currency={a.currency} trim />
              {a.kind === 'investment' && <span className="t-caption2 t-label-3">capitale versato</span>}
            </span>
          </Card>
        ))}
      </div>
    </section>
  );
}

/* ---------- Movimenti ---------- */
function TxRow({ t }: { t: TodayTx }) {
  const nav = useNav();
  const invalidate = useInvalidateMoney();
  const signed = t.type === 'income' ? t.amount : -t.amount;
  const cur = t.accountCurrency ?? 'EUR';
  const open = () => nav.push(`/moves/${t.id}`);
  const lp = useLongPressMenu(() => {
    const items: ActionItem[] = [
      { label: 'Apri', icon: <Icon name="ChevronRight" size={18} />, onSelect: open },
      { label: 'Copia importo', icon: <Icon name="Copy" size={18} />, onSelect: () => copyText(formatMoney(t.amount, { currency: cur, sign: 'never' }), 'Importo copiato') },
      { label: 'Copia titolo', icon: <Icon name="Copy" size={18} />, onSelect: () => copyText(t.title, 'Titolo copiato') },
    ];
    if (t.reviewStatus === 'pending_review') items.push({ label: 'Conferma', icon: <Icon name="Check" size={18} />, onSelect: async () => { await api.ai.confirm([t.id]); invalidate(); toast.success('Confermato'); } });
    items.push({ label: 'Elimina', icon: <Icon name="Trash2" size={18} />, destructive: true, onSelect: async () => {
      if (!(await confirmDestructive({ title: 'Eliminare il movimento?', message: t.title }))) return;
      try { await api.transactions.delete(t.id); invalidate(); toast.success('Movimento eliminato'); } catch { toast.error('Eliminazione non riuscita'); }
    } });
    return items;
  });
  return (
    <div {...lp}>
      <Row leading={<IconTile icon={t.categoryIcon || 'Tag'} color={t.categoryColor} seed={t.categoryName} />}
        title={t.title}
        subtitle={<>{t.reviewStatus === 'pending_review' && <span className="td-dot" aria-label="Da rivedere" />}{[formatDayRelative(t.transactionDate), t.accountName, t.categoryName].filter(Boolean).join(' · ')}</>}
        value={<Money value={signed} currency={cur} sign="auto" colored={t.type === 'income'} />} onClick={open} />
    </div>
  );
}

function Recent() {
  const nav = useNav();
  const { data, isLoading, isError, refetch } = useRecent();
  return (
    <Section title="Ultimi movimenti" list={false} action={<SectionLink label="Vedi tutti" onClick={() => nav.switchTab('moves')} />}>
      {isLoading ? <SkeletonRows count={5} /> : isError ? (
        <Card><InlineError>Impossibile caricare i movimenti.</InlineError><Button variant="plain" size="small" onClick={() => refetch()}>Riprova</Button></Card>
      ) : !data?.length ? (
        <Card className="td-empty"><EmptyState icon="Receipt" title="Nessun movimento" message="Tocca + per aggiungere il primo." /></Card>
      ) : <div className="ui-list" role="list">{data.map(t => <TxRow key={t.id} t={t} />)}</div>}
    </Section>
  );
}

/* ---------- Categorie del periodo ---------- */
function Categories({ period }: { period: Period }) {
  const nav = useNav();
  const { data, isLoading } = useSummary(period);
  const title = `Categorie · ${periodBounds(period).label}`;
  if (isLoading && !data) return <Section title={title} list={false}><Skeleton height={140} radius={14} /></Section>;
  const cats = data?.categories ?? [];
  if (!cats.length) return null;
  const cur = data?.currency ?? 'EUR';
  return (
    <Section title={title} list={false}
      footer={`Quota sul totale delle spese del periodo (${formatMoney(data?.totals.expense ?? 0, { currency: cur, trim: true })}).`}
      action={<SectionLink label="Analisi" onClick={() => nav.switchTab('insights')} />}>
      <Card padded={false}>
        {cats.slice(0, 5).map(c => (
          <div key={c.id} className="td-cat">
            <div className="td-cat-head">
              <IconTile icon={c.icon || 'Tag'} color={c.color ?? undefined} seed={c.name} size={29} />
              <span className="t-body td-cat-name">{c.name}</span>
              <span className="t-footnote t-label-2 tabular">{formatPercent(c.share)}</span>
              <Money className="t-body" value={c.amount} currency={cur} sign="never" trim />
            </div>
            <ProgressBar value={c.share} tone={`var(--c-${categoryToken(c.color, c.name)})`} height={4} aria-label={`${c.name} ${formatPercent(c.share)}`} />
          </div>
        ))}
      </Card>
    </Section>
  );
}

/* ---------- Prestiti ---------- */
function Loans() {
  const nav = useNav();
  const { data } = useActiveLoans();
  const liq = useLiquidity();
  const open = (data ?? []).map(l => ({ ...l, due: loanDue(l.amount, l.totalRepaid) })).filter(l => l.due > 0.005).sort((a, b) => b.due - a.due);
  if (!open.length) return null;
  // totale dal backend (convertito in valuta base); fallback locale solo se tutte le valute coincidono
  const cur = liq.data?.currency ?? 'EUR';
  const total = liq.data?.receivables ?? (open.every(l => l.currency === cur) ? open.reduce((s, l) => s + l.due, 0) : null);
  return (
    <Section title="Prestiti aperti" action={<><MetricInfo metric="receivables" /><SectionLink label="Tutti" onClick={() => nav.push('/more/loans')} /></>}
      footer={total != null ? `Totale da riavere ${formatMoney(total, { currency: cur, trim: true })} · capitale meno rimborsi` : undefined}>
      {open.slice(0, 3).map(l => (
        <Row key={l.id} leading={<IconTile icon="HandCoins" color="teal" />} title={l.title}
          subtitle={`${formatMoney(l.totalRepaid ?? 0, { currency: l.currency, trim: true })} restituiti su ${formatMoney(l.amount, { currency: l.currency, trim: true })}`}
          value={<Money value={l.due} currency={l.currency} />} onClick={() => nav.push('/more/loans')} />
      ))}
    </Section>
  );
}

/* ---------- Screen ---------- */
function Skeletons() {
  return (
    <div className="td-skel" aria-busy="true" aria-label="Caricamento">
      <Skeleton height={150} radius={20} /><Skeleton height={36} radius={9} /><Skeleton height={140} radius={20} /><SkeletonRows count={4} />
    </div>
  );
}

export default function Today() {
  const [period, setPeriod] = useState<Period>('month');
  const online = useOnline();
  const refresh = useRefreshAll();
  const dash = useSummary(period);
  const accounts = useAccounts();
  const failed = dash.isError && accounts.isError && !dash.data && !accounts.data;
  const loading = dash.isLoading && accounts.isLoading;

  return (
    <Page onRefresh={async () => { await refresh(); }}>
      <NavBar title="Oggi" subtitle={todayLabel()} trailing={<SyncIndicator />} />
      <div className="td-root">
        {!online && <Banner className="td-banner" tone="warning" title="Sei offline" message="Mostro gli ultimi dati salvati." icon="WifiOff" />}
        {failed ? (
          <div className="td-error">
            <EmptyState icon="WifiOff" title="Impossibile caricare" message="Controlla la connessione e riprova."
              action={<Button variant="tinted" size="medium" onClick={() => refresh()}>Riprova</Button>} />
          </div>
        ) : loading ? <Skeletons /> : (
          <>
            <Hero />
            <MonthBlock period={period} onPeriod={setPeriod} />
            <ReviewCard />
            <Upcoming />
            <Accounts />
            <Recent />
            <Categories period={period} />
            <Loans />
          </>
        )}
      </div>
    </Page>
  );
}
