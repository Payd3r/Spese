import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { nav, SyncIndicator } from '@/app';
import { useOnline } from '@/native';
import {
  BarChart, Button, Card, Delta, DonutChart, EmptyState, Heatmap, IconButton, IconTile, Money, NavBar, Page, ProgressBar,
  Ring, Row, Section, Segmented, Skeleton, categoryToken, formatMoney, formatNumber, formatPercent, toISODate,
} from '@/ui';
import { MetricInfo } from '@/features/metrics/MetricInfo';
import { paceCopy, pctChange, rangeLabel } from '@/features/metrics/calc';
import './insights.css';
import { barsStart, categoryRows, dayHeatmap, monthBuckets, periodRange, type PeriodKind } from './model';
import { useForecast, useFees, usePace, useRecurring, useSummary } from './queries';
import { CardSkeleton, CategoryRow, OfflineNote, SectionError, Section2 } from './parts';

const KIND_OPTIONS = [
  { value: 'month' as const, label: 'Mese' },
  { value: 'quarter' as const, label: 'Trim.' },
  { value: 'year' as const, label: 'Anno' },
];


export default function Insights() {
  const qc = useQueryClient();
  const online = useOnline();
  const [kind, setKind] = useState<PeriodKind>('month');
  const [offset, setOffset] = useState(0);

  const range = useMemo(() => periodRange(kind, offset), [kind, offset]);
  const prev = useMemo(() => periodRange(kind, offset - 1), [kind, offset]);
  // Fonte unica: /analytics/summary (valuta base, esclusioni standard, ultimo giorno incluso). Il periodo precedente è una seconda chiamata.
  const barsFrom = useMemo(() => toISODate(barsStart(kind, range)), [kind, range]);
  const cur = useSummary(range.startStr, range.endStr, barsFrom);
  const prevQ = useSummary(prev.startStr, prev.endStr);
  const tx = cur;
  const forecast = useForecast(offset === 0);
  const pace = usePace(offset === 0);
  const fees = useFees(range.start.getFullYear());
  const recurring = useRecurring();

  const refresh = () => qc.refetchQueries({ queryKey: ['insights'] });

  const data = useMemo(() => {
    const s = cur.data;
    return {
      totals: s?.totals ?? { income: 0, expense: 0, net: 0, savingsRate: null },
      prevTotals: prevQ.data?.totals ?? null,
      cats: categoryRows(s?.categories ?? [], prevQ.data?.categories ?? []),
      buckets: monthBuckets(s?.monthly ?? [], kind, range),
      merchants: s?.merchants ?? [], tags: s?.tags ?? [], heat: dayHeatmap(s?.daily ?? [], range),
    };
  }, [cur.data, prevQ.data, range, kind]);

  const changeKind = (k: PeriodKind) => { setKind(k); setOffset(0); };
  const loading = tx.isLoading;
  const failed = tx.isError && !tx.data;
  const empty = !loading && !failed && data.totals.income === 0 && data.totals.expense === 0;
  const { totals, prevTotals } = data;
  const rate = totals.savingsRate, prevRate = prevTotals?.savingsRate ?? null;
  const pts = rate != null && prevRate != null ? Math.round((rate - prevRate) * 100) : null;

  const slices = useMemo(() => {
    const top = data.cats.slice(0, 6);
    const rest = data.cats.slice(6).reduce((n, c) => n + c.amount, 0);
    const out = top.map((c) => ({ label: c.name, value: c.amount, color: `var(--c-${categoryToken(c.color, c.id)})` }));
    if (rest > 0) out.push({ label: 'Altre', value: rest, color: 'var(--c-gray)' });
    return out;
  }, [data.cats]);

  const recMonthly = useMemo(() => {
    const act = (recurring.data ?? []).filter((r) => r.active);
    const div = { monthly: 1, quarterly: 3, yearly: 12 } as const;
    return { count: act.length, total: act.reduce((n, r) => n + r.amount / div[r.frequency], 0) };
  }, [recurring.data]);

  return (
    <Page onRefresh={refresh} aria-label="Analisi">
        <NavBar title="Analisi" trailing={<SyncIndicator />} />
        <div className="ins-seg">
          <Segmented value={kind} onChange={changeKind} options={KIND_OPTIONS} aria-label="Periodo" />
        </div>
        <div className="ins-nav">
          <IconButton icon="ChevronLeft" label="Periodo precedente" variant="plain" onClick={() => setOffset((o) => o - 1)} />
          <span className="ins-nav-label" aria-live="polite">
            <span className="t-headline">{range.label}</span>
            {offset === 0 && <span className="t-footnote t-label-2" style={{ display: 'block' }}>in corso · {kind === 'month' ? rangeLabel(range.start, new Date()) : 'fino a oggi'}</span>}
          </span>
          <IconButton icon="ChevronRight" label="Periodo successivo" variant="plain" disabled={offset >= 0} onClick={() => setOffset((o) => Math.min(0, o + 1))} />
        </div>

        {!online && <div className="ins-pad" style={{ marginBottom: 12 }}><OfflineNote /></div>}

        {failed ? (
          <div className="ins-pad"><SectionError offline={!online} onRetry={() => tx.refetch()} /></div>
        ) : loading ? (
          <div className="ins-pad ins-row-gap" aria-busy="true">
            <CardSkeleton h={72} /><CardSkeleton h={170} /><CardSkeleton h={210} /><CardSkeleton h={120} />
          </div>
        ) : empty ? (
          <div className="ins-pad"><Card><EmptyState icon="BarChart3" title="Nessun movimento" message={`Non ci sono movimenti in ${range.label.toLowerCase()}.`}
            action={offset < 0 ? <Button variant="tinted" size="medium" onClick={() => setOffset(0)}>Torna al periodo attuale</Button> : undefined} /></Card></div>
        ) : (
          <>
            <Section2 title="Entrate e uscite" action={<MetricInfo metric="periodTotals" />}>
              <Card>
                <div className="ins-kpis">
                  <Kpi label="Entrate" value={totals.income} tone="t-positive" />
                  <Kpi label="Uscite" value={totals.expense} />
                  <Kpi label="Netto" value={totals.net} colored />
                </div>
                <div className="ins-chart-title t-footnote t-label-2"><span>Entrate per mese</span></div>
                <BarChart data={data.buckets.map((b) => ({ label: b.label, value: b.income }))} height={84} tone="positive" highlight={kind === 'month' ? 5 : undefined}
                  format={(v) => formatMoney(v, { trim: true })} aria-label="Entrate per mese" />
                <div className="ins-chart-title t-footnote t-label-2"><span>Uscite per mese</span></div>
                <BarChart data={data.buckets.map((b) => ({ label: b.label, value: b.expense }))} height={84} tone="negative" highlight={kind === 'month' ? 5 : undefined}
                  format={(v) => formatMoney(v, { trim: true })} aria-label="Uscite per mese" />
              </Card>
            </Section2>

            <Section2 title="Tasso di risparmio" action={<MetricInfo metric="savingsRate" />}>
              <Card>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <Ring value={rate ?? 0} size={72} stroke={8} tone={rate != null && rate < 0 ? 'negative' : 'accent'} aria-label="Tasso di risparmio">
                    <span className="t-footnote tabular">{formatPercent(rate)}</span>
                  </Ring>
                  <div style={{ minWidth: 0 }}>
                    <div className="t-headline">{rate == null ? 'Nessuna entrata nel periodo' : rate >= 0 ? `Risparmi il ${formatPercent(rate, 0)} delle entrate` : 'Stai spendendo più di quanto entra'}</div>
                    <div className="t-footnote t-label-2" style={{ marginTop: 4 }}>
                      (entrate − spese) ÷ entrate
                      {pts != null && <> · periodo precedente {formatPercent(prevRate)} ({pts > 0 ? '+' : pts < 0 ? '−' : ''}{formatNumber(Math.abs(pts))} pt)</>}
                    </div>
                  </div>
                </div>
              </Card>
            </Section2>

            <Section2 title="Categorie di spesa" action={<MetricInfo metric="categories" />}>
              {data.cats.length === 0 ? <Card><EmptyState icon="PieChart" title="Nessuna spesa" message="Nel periodo non risultano uscite." /></Card> : (
                <>
                  <Card style={{ marginBottom: 12 }}>
                    <div className="ins-center">
                      <DonutChart slices={slices} size={176} thickness={22} legend={false}>
                        <span className="t-footnote t-label-2">Spesa</span>
                        <Money value={totals.expense} className="t-title3" />
                        {pctChange(totals.expense, prevTotals?.expense) != null && <Delta value={pctChange(totals.expense, prevTotals?.expense)!} inverse />}
                      </DonutChart>
                    </div>
                  </Card>
                  <div className="ui-list" role="list">
                    {data.cats.map((c) => <CategoryRow key={c.id} row={c} range={range} />)}
                  </div>
                  <p className="t-footnote t-label-2 ui-section-foot">Variazione rispetto a {prev.label.toLowerCase()}. Tieni premuto per il trend della categoria.</p>
                </>
              )}
            </Section2>

            {offset === 0 && (
              <Section2 title="Ritmo di spesa" action={<MetricInfo metric="paceRing" />}>
                {pace.isLoading ? <CardSkeleton h={64} /> : pace.data ? (() => {
                  const pc = paceCopy(pace.data);
                  return (
                    <Card>
                      <div className="t-headline">{pc.headline}{pace.data.ratio != null && <span className="t-label-2 tabular"> · {formatPercent(pace.data.ratio)} della media</span>}</div>
                      <div className="t-footnote t-label-2" style={{ margin: '4px 0 10px' }}>
                        {pace.data.average > 0
                          ? <>Fino al giorno {pace.data.day}: {formatMoney(pace.data.current, { trim: true })} · media dei mesi precedenti alla stessa data {formatMoney(pace.data.average, { trim: true })}</>
                          : pc.detail}
                      </div>
                      <ProgressBar value={pace.data.average > 0 ? pace.data.current / pace.data.average : 0} tone="accent" height={8} aria-label="Spesa rispetto alla media" />
                    </Card>
                  );
                })() : <SectionError offline={!online} onRetry={() => pace.refetch()} />}
              </Section2>
            )}

            {offset === 0 && (
              <Section2 title="Previsione fine mese" action={<MetricInfo metric="forecast" />}>
                {forecast.isLoading ? <CardSkeleton h={64} /> : forecast.data ? (
                  <Card>
                    <div className="t-footnote t-label-2">Liquidità stimata a fine mese</div>
                    <Money value={forecast.data.projected} colored className="t-title1" currency={forecast.data.currency} />
                    <div className="t-footnote t-label-2" style={{ marginTop: 4 }}>
                      Oggi {formatMoney(forecast.data.liquidity, { trim: true })} − ricorrenti in arrivo {formatMoney(forecast.data.remainingRecurring, { trim: true })}
                    </div>
                  </Card>
                ) : <SectionError offline={!online} onRetry={() => forecast.refetch()} />}
              </Section2>
            )}

            <Section2 title={`Commissioni ${range.start.getFullYear()}`}>
              {fees.isLoading ? <CardSkeleton h={96} /> : fees.data ? (
                fees.data.total <= 0 ? <Card><div className="t-subhead t-label-2">Nessuna commissione rilevata.</div></Card> : (
                  <Card>
                    <Money value={fees.data.total} className="t-title2" />
                    <BarChart data={fees.data.byMonth.map((v, i) => ({ label: ['G', 'F', 'M', 'A', 'M', 'G', 'L', 'A', 'S', 'O', 'N', 'D'][i], value: v }))} height={64} tone="warning"
                      format={(v) => formatMoney(v)} aria-label="Commissioni per mese" />
                    <div style={{ marginTop: 8 }}>
                      {fees.data.items.slice(0, 3).map((f) => (
                        <div key={f.id} className="t-footnote" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '4px 0' }}>
                          <span className="t-truncate">{f.title}</span><Money value={f.amount} className="t-label-2" />
                        </div>
                      ))}
                    </div>
                  </Card>
                )
              ) : <SectionError offline={!online} onRetry={() => fees.refetch()} />}
            </Section2>

            <Section title="Ricorrenti" footer="Totale mensile stimato delle spese ricorrenti attive.">
              {recurring.isLoading ? <Row title={<Skeleton width="50%" height={14} />} /> : (
                <Row leading={<IconTile icon="Repeat" color="indigo" />} title={recurring.isError ? 'Non disponibili' : `${recMonthly.count} attive`}
                  subtitle={recurring.isError ? undefined : 'al mese'} value={recurring.isError ? undefined : <Money value={recMonthly.total} />}
                  accessory="chevron" onClick={() => nav.push('/more/recurring')} />
              )}
            </Section>

            {data.merchants.length > 0 && (
              <Section title="Top merchant" footer="Per spesa totale nel periodo.">
                {data.merchants.map((m) => (
                  <Row key={m.name} title={m.name} subtitle={`${m.count} moviment${m.count === 1 ? 'o' : 'i'}`} value={<Money value={m.amount} />} />
                ))}
              </Section>
            )}

            {data.tags.length > 0 && (
              <Section title="Top tag">
                {data.tags.map((t) => (
                  <Row key={t.name} leading={<IconTile icon="Hash" color="teal" />} title={t.name} subtitle={`${t.count} moviment${t.count === 1 ? 'o' : 'i'}`} value={<Money value={t.amount} />} />
                ))}
              </Section>
            )}

            <Section2 title="Giorni di spesa">
              <Card>
                <div className="ins-hm" data-kind={kind}>
                  <Heatmap values={data.heat.values} titles={data.heat.titles} tone="accent"
                    aria-label={`Mappa dei giorni di spesa, ${data.heat.active} giorni con spese`} />
                </div>
                <p className="t-footnote t-label-2" style={{ marginTop: 8 }}>{data.heat.active} giorni con spese · più scuro = spesa maggiore</p>
              </Card>
            </Section2>
          </>
        )}
    </Page>
  );
}

function Kpi({ label, value, tone, colored }: { label: string; value: number; tone?: string; colored?: boolean }) {
  return (
    <div className="ins-kpi">
      <span className="t-footnote t-label-2">{label}</span>
      <Money value={value} colored={colored} className={`t-headline ${tone ?? ''}`} trim />
    </div>
  );
}
