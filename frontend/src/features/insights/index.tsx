import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { nav, SyncIndicator, useIsDesktop } from '@/app';
import { useOnline } from '@/native';
import {
  BarChart, Button, Card, Delta, DonutChart, EmptyState, Heatmap, IconButton, IconTile, Money, NavBar, Page, ProgressBar,
  Ring, Row, Section, Segmented, Skeleton, seriesColor, type Slice, formatMoney, formatNumber, formatPercent, toISODate,
} from '@/ui';
import { MetricInfo } from '@/features/metrics/MetricInfo';
import { paceShort, pctChange } from '@/features/metrics/calc';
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
  const isDesktop = useIsDesktop();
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
    const top = data.cats.slice(0, 5);
    const rest = data.cats.slice(5).reduce((n, c) => n + c.amount, 0);
    const out: Slice[] = top.map((c) => ({ label: c.name, value: c.amount }));
    if (rest > 0) out.push({ label: 'Altre', value: rest, color: seriesColor(5) });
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
        <div className="ins-controls">
          <div className="ins-seg">
            <Segmented value={kind} onChange={changeKind} options={KIND_OPTIONS} aria-label="Periodo" />
          </div>
          <div className="ins-nav">
            <IconButton icon="ChevronLeft" label="Periodo precedente" variant="plain" onClick={() => setOffset((o) => o - 1)} />
            <span className="ins-nav-label" aria-live="polite">
              <span className="t-headline">{range.label}</span>
            </span>
            <IconButton icon="ChevronRight" label="Periodo successivo" variant="plain" disabled={offset >= 0} onClick={() => setOffset((o) => Math.min(0, o + 1))} />
          </div>
        </div>

        {!online && <div className="ins-pad" style={{ marginBottom: 12 }}><OfflineNote /></div>}

        {failed ? (
          <div className="ins-pad"><SectionError offline={!online} onRetry={() => tx.refetch()} /></div>
        ) : loading ? (
          <div className="ins-pad ins-row-gap" aria-busy="true">
            <CardSkeleton h={290} /><CardSkeleton h={96} /><CardSkeleton h={200} /><CardSkeleton h={140} />
          </div>
        ) : empty ? (
          <div className="ins-pad"><Card><EmptyState icon="BarChart3" title="Nessun movimento"
            action={offset < 0 ? <Button variant="tinted" size="medium" onClick={() => setOffset(0)}>Torna al periodo attuale</Button> : undefined} /></Card></div>
        ) : (
          <div className="ins-grid">
            <div className="ins-grid-top">
              <Section2 title="Entrate e uscite" className="ins-flow-sec" action={<MetricInfo metric="periodTotals" />}>
                <Card>
                  <div className="ins-kpis">
                    <Kpi label="Entrate" value={totals.income} tone="t-positive" />
                    <Kpi label="Uscite" value={totals.expense} />
                    <Kpi label="Netto" value={totals.net} colored />
                  </div>
                  <div className="ins-bars-pair">
                    <div className="ins-bars-col">
                      <div className="ins-chart-title t-footnote t-label-2"><span>Entrate per mese</span></div>
                      <BarChart data={data.buckets.map((b) => ({ label: b.label, value: b.income }))} height={84} tone="positive" highlight={kind === 'month' ? 5 : undefined}
                        format={(v) => formatMoney(v, { trim: true })} aria-label="Entrate per mese" />
                    </div>
                    <div className="ins-bars-col">
                      <div className="ins-chart-title t-footnote t-label-2"><span>Uscite per mese</span></div>
                      <BarChart data={data.buckets.map((b) => ({ label: b.label, value: b.expense }))} height={84} tone="negative" highlight={kind === 'month' ? 5 : undefined}
                        format={(v) => formatMoney(v, { trim: true })} aria-label="Uscite per mese" />
                    </div>
                  </div>
                </Card>
              </Section2>

              <div className="ins-rail-top">
                <Section2 title="Tasso di risparmio" action={<MetricInfo metric="savingsRate" />}>
                  <Card>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <Ring value={rate ?? 0} size={72} stroke={8} tone={rate != null && rate < 0 ? 'negative' : 'accent'} aria-label="Tasso di risparmio">
                        <span className="t-footnote tabular">{formatPercent(rate)}</span>
                      </Ring>
                      <div style={{ minWidth: 0 }}>
                        <div className="t-headline">{rate == null ? 'Nessuna entrata nel periodo' : rate >= 0 ? `Risparmi il ${formatPercent(rate, 0)} delle entrate` : 'Stai spendendo più di quanto entra'}</div>
                        <div className="t-footnote t-label-2" style={{ marginTop: 4 }}>
                          {pts != null ? `${pts > 0 ? '+' : pts < 0 ? '−' : ''}${formatNumber(Math.abs(pts))} pt sul periodo precedente` : null}
                        </div>
                      </div>
                    </div>
                  </Card>
                </Section2>

                {offset === 0 && (
                  <Section2 title="Ritmo" action={<MetricInfo metric="paceRing" />}>
                    {pace.isLoading ? <CardSkeleton h={64} /> : pace.data ? (() => {
                                        return (
                        <Card>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                            <Money value={pace.data.current} currency={pace.data.currency} className="t-title3" trim sign="never" />
                            <span className="t-subhead t-label-2">{paceShort(pace.data) ?? 'Storico insufficiente'}</span>
                          </div>
                          {pace.data.average > 0 && <ProgressBar value={pace.data.current / Math.max(pace.data.current, pace.data.average)} tone="accent" height={6} className="ins-pace-bar" aria-label={`Spesa rispetto alla media: ${formatPercent(pace.data.ratio)}`} />}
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
                        <Money value={forecast.data.projected} className="t-title1" currency={forecast.data.currency} />
                      </Card>
                    ) : <SectionError offline={!online} onRetry={() => forecast.refetch()} />}
                  </Section2>
                )}
              </div>
            </div>

            <Section2 title="Categorie di spesa" className="ins-cats-sec" action={<MetricInfo metric="categories" />}>
              {data.cats.length === 0 ? <Card><EmptyState icon="PieChart" title="Nessuna spesa" /></Card> : (
                <div className="ins-cats-grid">
                  <Card className="ins-cats-donut">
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
                </div>
              )}
            </Section2>

            <div className="ins-grid-mid">
              <Section2 title={`Commissioni ${range.start.getFullYear()}`} className="ins-fees-sec">
                {fees.isLoading ? <CardSkeleton h={96} /> : fees.data ? (
                  fees.data.total <= 0 ? <Card><div className="t-subhead t-label-2">Nessuna commissione rilevata.</div></Card> : (
                    <Card>
                      <Money value={fees.data.total} className="t-title2" />
                      <BarChart data={fees.data.byMonth.map((v, i) => ({ label: ['G', 'F', 'M', 'A', 'M', 'G', 'L', 'A', 'S', 'O', 'N', 'D'][i], value: v }))} height={84} tone="warning"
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

              <div className="ins-mid-col ins-mid-right">
                <Section title="Ricorrenti">
                  {recurring.isLoading ? <Row title={<Skeleton width="50%" height={14} />} /> : (
                    <Row leading={<IconTile icon="Repeat" color="indigo" />} title={recurring.isError ? 'Non disponibili' : `${recMonthly.count} attive`}
                      subtitle={recurring.isError ? undefined : 'al mese'} value={recurring.isError ? undefined : <Money value={recMonthly.total} />}
                      accessory="chevron" onClick={() => nav.push('/more/recurring')} />
                  )}
                </Section>

                {data.merchants.length > 0 && (
                  <Section title="Top merchant">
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
              </div>

              <Section2 title="Giorni di spesa" className="ins-hm-sec">
                <Card>
                  {isDesktop && kind === 'month' ? (
                    <MonthCalendarHeatmap daily={cur.data?.daily ?? []} range={range} activeCount={data.heat.active} />
                  ) : (
                    <>
                      <div className="ins-hm" data-kind={kind}>
                        <Heatmap values={data.heat.values} titles={data.heat.titles} tone="accent"
                          aria-label={`Mappa dei giorni di spesa, ${data.heat.active} giorni con spese`} />
                      </div>
                      <p className="t-footnote t-label-2" style={{ marginTop: 10 }}>{data.heat.active} giorni con spese</p>
                    </>
                  )}
                </Card>
              </Section2>
            </div>
          </div>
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

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
function MonthCalendarHeatmap({ daily, range, activeCount }: { daily: Array<{ date: string; amount: number }>; range: { start: Date; end: Date; startStr: string; endStr: string }; activeCount: number }) {
  const today = toISODate(new Date());
  const per = new Map(daily.map((d) => [d.date, d.amount]));
  const lead = (range.start.getDay() + 6) % 7;
  const cells: Array<{ day: number | null; amount: number | null; date: string }> = [];
  for (let i = 0; i < lead; i++) cells.push({ day: null, amount: null, date: '' });
  let max = 0, maxDate = '', total = 0, elapsed = 0;
  for (let d = new Date(range.start); d <= range.end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const k = toISODate(d);
    const future = k > today;
    const amt = future ? null : (per.get(k) ?? 0);
    if (!future) elapsed += 1;
    if (amt != null && amt > 0) {
      total += amt;
      if (amt > max) { max = amt; maxDate = `${d.getDate()} ${['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'][d.getMonth()]}`; }
    }
    cells.push({ day: d.getDate(), amount: amt, date: k });
  }
  const avgActive = activeCount > 0 ? total / activeCount : 0;
  const scaleMax = Math.max(1e-9, max);
  return (
    <div className="ins-cal-wrap">
      <div className="ins-cal-main">
        <div className="ins-cal-dow" aria-hidden>
          {WEEKDAYS.map((w) => <span key={w}>{w}</span>)}
        </div>
        <div className="ins-cal-grid" role="img" aria-label={`Calendario giorni di spesa: ${activeCount} giorni attivi`}>
          {cells.map((c, idx) => {
            if (c.day == null) return <span key={idx} className="ins-cal-cell is-pad" aria-hidden />;
            if (c.amount == null) return <span key={idx} className="ins-cal-cell is-future" title={`${c.date}: futuro`}>{c.day}</span>;
            const bg = c.amount <= 0
              ? 'var(--fill-3)'
              : `color-mix(in srgb, var(--accent) ${Math.round(24 + (c.amount / scaleMax) * 76)}%, transparent)`;
            const strong = c.amount > 0 && c.amount / scaleMax > 0.55;
            return (
              <span
                key={idx}
                className={strong ? 'ins-cal-cell is-strong' : 'ins-cal-cell'}
                style={{ background: bg }}
                title={`${c.date}: ${formatMoney(c.amount, { trim: true })}`}
              >
                {c.day}
              </span>
            );
          })}
        </div>
      </div>
      <div className="ins-cal-side">
        <div className="ins-cal-stat">
          <span className="t-caption t-label-2">Giorni con spese</span>
          <span className="t-title3 tabular">{activeCount}<span className="t-footnote t-label-2"> / {elapsed}</span></span>
        </div>
        <div className="ins-cal-stat">
          <span className="t-caption t-label-2">Media giornaliera attiva</span>
          <Money value={avgActive} className="t-headline" trim />
        </div>
        {max > 0 && (
          <div className="ins-cal-stat">
            <span className="t-caption t-label-2">Picco ({maxDate})</span>
            <Money value={max} className="t-headline" trim />
          </div>
        )}
        <div className="ins-cal-legend t-caption2 t-label-2" aria-hidden>
          <span>Meno</span>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <i key={t} style={{ background: t === 0 ? 'var(--fill-3)' : `color-mix(in srgb, var(--accent) ${Math.round(24 + t * 76)}%, transparent)` }} />
          ))}
          <span>Più</span>
        </div>
      </div>
    </div>
  );
}
