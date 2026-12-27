import { useMemo, useState } from 'react';
import { SyncIndicator, useIsDesktop, useNav, useOnline, useLongPressMenu, confirmDestructive, copyText, toast, haptic } from '@/app';
import type { ActionItem } from '@/native/overlays';
import {
  Page, NavBar, Section, Row, Card, Segmented, Money, IconTile, Icon, Banner, Button,
  EmptyState, InlineError, Skeleton, SkeletonRows, ProgressBar, formatMoney, formatPercent, formatDayRelative, formatDate, categoryToken,
} from '@/ui';
import { api } from '@/lib/api';
import {
  type Period, type TodayTx, useAccounts, useActiveLoans, useSummary, useForecast, useInvalidateMoney,
  usePace, useRecent, useRefreshAll, useReviewCount, useSummaryRange,
} from './data';
import { MetricInfo } from '@/features/metrics/MetricInfo';
import { loanDue, paceShort, periodBounds } from '@/features/metrics/calc';
import { SpendChart } from './SpendChart';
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

/* ---------- Hero: spesa del periodo ---------- */
const pad2 = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
const dim = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

function cumulative(daily: Array<{ date: string; amount: number }> | undefined, start: Date, days: number) {
  const by = new Map((daily ?? []).map(d => [d.date, d.amount]));
  let run = 0;
  return Array.from({ length: days }, (_, i) => {
    run += by.get(iso(start.getFullYear(), start.getMonth(), start.getDate() + i)) ?? 0;
    return run;
  });
}

function HeroSkeleton() {
  return (
    <Card className="td-hero" aria-busy="true" aria-label="Caricamento">
      <Skeleton width={96} height={13} />
      <Skeleton width={190} height={40} radius={10} style={{ marginTop: 10 }} />
      <Skeleton height={132} radius={12} style={{ marginTop: 20 }} />
      <div className="td-hero-stats"><Skeleton width="60%" height={32} /><Skeleton width="60%" height={32} /></div>
    </Card>
  );
}

function Hero({ period }: { period: Period }) {
  const sum = useSummary(period);
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  const isMonth = period === 'month';
  const prevStart = iso(m === 0 ? y - 1 : y, (m + 11) % 12, 1);
  const prevEnd = iso(m === 0 ? y - 1 : y, (m + 11) % 12, dim(m === 0 ? y - 1 : y, (m + 11) % 12));
  const prevQ = useSummaryRange(prevStart, prevEnd, isMonth);
  const t = sum.data?.totals;
  const cur = sum.data?.currency ?? 'EUR';
  const b = periodBounds(period);

  const chart = useMemo(() => {
    if (!sum.data || period === 'day') return null;
    const [sy, sm, sd] = b.start.split('-').map(Number);
    const start = new Date(sy, sm - 1, sd);
    const days = Math.round((new Date(y, m, now.getDate()).getTime() - start.getTime()) / 864e5) + 1;
    const curSeries = cumulative(sum.data.daily, start, days);
    const label = (i: number) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      return period === 'month' && i === 0 ? `1 ${SHORT[m]}` : `${d.getDate()} ${SHORT[d.getMonth()]}`;
    };
    const prev = isMonth && prevQ.data ? cumulative(prevQ.data.daily, new Date(Number(prevStart.slice(0, 4)), Number(prevStart.slice(5, 7)) - 1, 1), dim(m === 0 ? y - 1 : y, (m + 11) % 12)) : undefined;
    return { cur: curSeries, prev, slots: isMonth ? dim(y, m) : days, label };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sum.data, prevQ.data, period]);

  if (!t) {
    if (sum.isError) return <Card className="td-hero"><InlineError>Impossibile caricare le statistiche.</InlineError><Button variant="plain" size="small" onClick={() => sum.refetch()}>Riprova</Button></Card>;
    return <HeroSkeleton />;
  }
  return (
    <Card className="td-hero" aria-busy={sum.isFetching && !sum.isLoading}>
      <div className="td-hero-label">
        <span className="t-subhead t-label-2">Spese · {b.label}</span>
        <MetricInfo metric="periodTotals" />
      </div>
      <Money value={t.expense} currency={cur} sign="never" hero />
      {chart && chart.cur.length > 1 && <SpendChart cur={chart.cur} prev={chart.prev} slots={chart.slots} label={chart.label} currency={cur} />}
      <div className="td-hero-stats">
        <div className="td-stat"><span className="t-caption t-label-2">Entrate</span><Money className="t-callout td-num" value={t.income} currency={cur} sign="never" trim /></div>
        <div className="td-stat"><span className="t-caption t-label-2">Netto</span><Money className="t-callout td-num" value={t.net} currency={cur} sign="always" colored trim /></div>
      </div>
    </Card>
  );
}

/* ---------- Ritmo + Previsione (solo mese) ---------- */
function PaceCard() {
  const pace = usePace();
  const pc = pace.data;
  if (pace.isLoading) return <Card className="td-compact" aria-busy="true" aria-label="Caricamento"><Skeleton width={70} height={16} /><Skeleton height={6} radius={3} /><Skeleton width={110} height={12} /></Card>;
  if (pace.isError) return <Card className="td-compact"><InlineError>Ritmo non disponibile.</InlineError><Button variant="plain" size="small" onClick={() => pace.refetch()}>Riprova</Button></Card>;
  if (!pc) return null;
  const short = paceShort(pc);
  const hasAvg = !!short && pc.average > 0;
  const over = hasAvg && pc.ratio != null && pc.ratio >= 1.05;
  const scale = Math.max(pc.current, pc.average, 1);
  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / scale) * 100))}%`;
  return (
    <Card className="td-pace-card">
      <div className="td-pace-head">
        <span className="t-subhead t-label-2 td-compact-title">Ritmo di spesa <MetricInfo metric="paceRing" /></span>
        {hasAvg && <span className={`td-pace-chip${over ? ' is-over' : ''}`}>{short}</span>}
      </div>
      <Money className="t-title2 td-pace-amount" value={pc.current} currency={pc.currency} sign="never" trim />
      {hasAvg ? (
        <>
          <div className="td-pace-track" role="img" aria-label={`Speso ${formatMoney(pc.current, { currency: pc.currency, sign: 'never' })} contro una media di ${formatMoney(pc.average, { currency: pc.currency, sign: 'never' })}`}>
            <span className={`td-pace-fill${over ? ' is-over' : ''}`} style={{ width: pct(pc.current) }} />
            <span className="td-pace-tick" style={{ left: pct(pc.average) }} />
          </div>
          <div className="td-pace-foot t-footnote t-label-2">
            <span>Speso finora</span>
            <span>Media <Money className="td-num" value={pc.average} currency={pc.currency} sign="never" trim /></span>
          </div>
        </>
      ) : <span className="t-footnote t-label-2">Storico insufficiente per il confronto</span>}
    </Card>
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
    <section className="td-accounts-sec" aria-label="Conti">
      <div className="ui-section-head" style={{ margin: '0 var(--page-x)' }}>
        <h2 className="t-footnote ui-section-title">Conti</h2>
        <SectionLink label="Tutti" onClick={() => nav.push('/more/accounts')} />
      </div>
      <div className="td-accounts">
        {data.map(a => (
          <Card key={a.id} className="td-acc" onClick={() => nav.push('/more/accounts')} aria-label={`${a.name}, ${formatMoney(a.balance, { currency: a.currency })}`}>
            <IconTile icon={a.icon || 'Wallet'} color={a.kind === 'investment' ? 'purple' : 'blue'} seed={a.name} />
            <span className="td-acc-info">
              <span className="t-footnote t-label-2 td-acc-name">{a.name}</span>
              <Money className="t-headline td-acc-bal" value={a.balance} currency={a.currency} trim />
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
        <Card className="td-empty"><EmptyState icon="Receipt" title="Nessun movimento" /></Card>
      ) : <div className="ui-list" role="list">{data.map(t => <TxRow key={t.id} t={t} />)}</div>}
    </Section>
  );
}

/* ---------- Categorie del periodo ---------- */
function Categories({ period }: { period: Period }) {
  const nav = useNav();
  const { data, isLoading } = useSummary(period);
  const title = `Categorie · ${periodBounds(period).label}`;
  if (isLoading && !data) return <Section title={title} list={false}><Card padded={false} aria-busy="true" aria-label="Caricamento">{[0, 1, 2, 3, 4].map(i => (
    <div key={i} className="td-cat"><Skeleton width={36} height={36} radius={9} /><div className="td-cat-main"><div className="td-cat-head"><Skeleton width="45%" height={15} /><Skeleton width={56} height={15} style={{ marginLeft: 'auto' }} /></div><Skeleton height={4} radius={2} /></div></div>
  ))}</Card></Section>;
  const cats = data?.categories ?? [];
  if (!cats.length) return null;
  const cur = data?.currency ?? 'EUR';
  return (
    <Section title={title} list={false}
      action={<SectionLink label="Analisi" onClick={() => nav.switchTab('insights')} />}>
      <Card padded={false}>
        {cats.slice(0, 5).map(c => (
          <div key={c.id} className="td-cat">
            <IconTile icon={c.icon || 'Tag'} color={c.color ?? undefined} seed={c.name} size={36} />
            <div className="td-cat-main">
              <div className="td-cat-head">
                <span className="t-body td-cat-name">{c.name}</span>
                <span className="t-footnote t-label-2 tabular">{formatPercent(c.share)}</span>
                <Money className="t-body" value={c.amount} currency={cur} sign="never" trim />
              </div>
              <ProgressBar value={c.share} tone={`var(--c-${categoryToken(c.color, c.name)})`} height={4} aria-label={`${c.name} ${formatPercent(c.share)}`} />
            </div>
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
  const open = (data ?? []).map(l => ({ ...l, due: loanDue(l.amount, l.totalRepaid) })).filter(l => l.due > 0.005).sort((a, b) => b.due - a.due);
  if (!open.length) return null;
  // totale dal backend (convertito in valuta base); fallback locale solo se tutte le valute coincidono
  return (
    <Section title="Prestiti aperti" action={<SectionLink label="Tutti" onClick={() => nav.push('/more/loans')} />}>
      {open.slice(0, 3).map(l => (
        <Row key={l.id} leading={<IconTile icon="HandCoins" color="teal" />} title={l.title}
          subtitle={`${formatMoney(l.totalRepaid ?? 0, { currency: l.currency, trim: true })} di ${formatMoney(l.amount, { currency: l.currency, trim: true })}`}
          value={<Money value={l.due} currency={l.currency} />} onClick={() => nav.push('/more/loans')} />
      ))}
    </Section>
  );
}

/* ---------- Screen ---------- */
export default function Today() {
  const [period, setPeriod] = useState<Period>('month');
  const isDesktop = useIsDesktop();
  const online = useOnline();
  const refresh = useRefreshAll();
  const dash = useSummary(period);
  const accounts = useAccounts();
  const failed = dash.isError && accounts.isError && !dash.data && !accounts.data;

  const segControl = <Segmented aria-label="Periodo" value={period} onChange={v => { haptic('selection'); setPeriod(v); }} options={PERIODS} />;

  return (
    <Page onRefresh={async () => { await refresh(); }}>
      <NavBar title="Oggi" subtitle={todayLabel()} trailing={isDesktop ? (
        <div className="td-nav-trail">
          <div className="td-nav-seg">{segControl}</div>
          <SyncIndicator />
        </div>
      ) : <SyncIndicator />} />
      <div className="td-root">
        {!online && <Banner className="td-banner" tone="warning" title="Sei offline" icon="WifiOff" />}
        {failed ? (
          <div className="td-error">
            <EmptyState icon="WifiOff" title="Impossibile caricare" message="Controlla la connessione."
              action={<Button variant="tinted" size="medium" onClick={() => refresh()}>Riprova</Button>} />
          </div>
        ) : (
          <>
            {!isDesktop && <div className="td-seg">{segControl}</div>}
            <div className="td-grid-top">
              <div className="td-main-top">
                <Hero period={period} />
              </div>
              <div className="td-rail-top">
                {period === 'month' && <PaceCard />}
                <div className="td-gap" />
                <ReviewCard />
                <Accounts />
              </div>
            </div>
            <div className="td-grid-bottom">
              <div className="td-main-bottom">
                <Recent />
              </div>
              <div className="td-rail-bottom">
                <Categories period={period} />
                <Upcoming />
                <Loans />
              </div>
            </div>
          </>
        )}
      </div>
    </Page>
  );
}
