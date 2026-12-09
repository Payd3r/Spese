import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { nav, SyncIndicator } from '@/app';
import { useOnline } from '@/native';
import {
  BarChart, Button, Card, Delta, DonutChart, EmptyState, Heatmap, IconButton, IconTile, Money, NavBar, Page, ProgressBar,
  Ring, Row, Section, Segmented, Skeleton, categoryToken, formatMoney, formatPercent, toISODate,
} from '@/ui';
import './insights.css';
import {
  between, categoryRows, counted, dayHeatmap, monthBuckets, periodRange, topMerchants, topTags, totalsOf,
  type PeriodKind,
} from './model';
import { useForecast, useFees, usePace, useRecurring, useTransactions } from './queries';
import { CardSkeleton, CategoryRow, OfflineNote, SectionError, Section2 } from './parts';

const KIND_OPTIONS = [
  { value: 'month' as const, label: 'Mese' },
  { value: 'quarter' as const, label: 'Trim.' },
  { value: 'year' as const, label: 'Anno' },
];

const PACE_TONE = { green: 'positive', yellow: 'warning', red: 'negative', unknown: 'accent' } as const;
const PACE_TEXT = { green: 'In linea', yellow: 'Poco sopra la media', red: 'Sopra la media', unknown: 'Dati insufficienti' } as const;

export default function Insights() {
  const qc = useQueryClient();
  const online = useOnline();
  const [kind, setKind] = useState<PeriodKind>('month');
  const [offset, setOffset] = useState(0);

  const range = useMemo(() => periodRange(kind, offset), [kind, offset]);
  const prev = useMemo(() => periodRange(kind, offset - 1), [kind, offset]);
  // One fetch covers current period, previous period and the monthly bars.
  const fetchStart = useMemo(() => {
    const barsStart = kind === 'month' ? new Date(range.start.getFullYear(), range.start.getMonth() - 5, 1) : range.start;
    return toISODate(prev.start < barsStart ? prev.start : barsStart);
  }, [kind, range, prev]);

  const tx = useTransactions(fetchStart, range.endStr);
  const forecast = useForecast(offset === 0);
  const pace = usePace(offset === 0);
  const fees = useFees(range.start.getFullYear());
  const recurring = useRecurring();

  const refresh = () => qc.refetchQueries({ queryKey: ['insights'] });

  const data = useMemo(() => {
    const all = (tx.data ?? []).filter(counted);
    const cur = between(all, range.startStr, range.endStr);
    const pre = between(all, prev.startStr, prev.endStr);
    const exp = cur.filter((t) => t.type === 'expense');
    return {
      cur, totals: totalsOf(cur), prevTotals: totalsOf(pre),
      cats: categoryRows(exp, pre.filter((t) => t.type === 'expense')),
      buckets: monthBuckets(all, kind, range),
      merchants: topMerchants(exp), tags: topTags(exp), heat: dayHeatmap(exp, range),
    };
  }, [tx.data, range, prev, kind]);

  const changeKind = (k: PeriodKind) => { setKind(k); setOffset(0); };
  const loading = tx.isLoading;
  const failed = tx.isError && !tx.data;
  const empty = !loading && !failed && data.cur.length === 0;
  const { totals, prevTotals } = data;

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
          <span className="ins-nav-label t-headline" aria-live="polite">{range.label}</span>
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
            <Section2 title="Entrate e uscite">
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

            <Section2 title="Tasso di risparmio">
              <Card>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <Ring value={totals.rate ?? 0} size={72} stroke={8} tone={(totals.rate ?? 0) >= 0.1 ? 'positive' : (totals.rate ?? 0) > 0 ? 'warning' : 'negative'} aria-label="Tasso di risparmio">
                    <span className="t-footnote tabular">{totals.rate == null ? '–' : formatPercent(totals.rate, 0)}</span>
                  </Ring>
                  <div style={{ minWidth: 0 }}>
                    <div className="t-headline">{totals.rate == null ? 'Nessuna entrata nel periodo' : totals.rate >= 0 ? `Risparmi il ${formatPercent(totals.rate, 0)} delle entrate` : 'Stai spendendo più di quanto entra'}</div>
                    {prevTotals.rate != null && totals.rate != null && (
                      <div className="t-footnote t-label-2" style={{ marginTop: 4 }}>
                        Periodo precedente {formatPercent(prevTotals.rate, 0)} <Delta value={totals.rate - prevTotals.rate} />
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            </Section2>

            <Section2 title="Categorie di spesa">
              {data.cats.length === 0 ? <Card><EmptyState icon="PieChart" title="Nessuna spesa" message="Nel periodo non risultano uscite." /></Card> : (
                <>
                  <Card style={{ marginBottom: 12 }}>
                    <div className="ins-center">
                      <DonutChart slices={slices} size={176} thickness={22} legend={false}>
                        <span className="t-footnote t-label-2">Spesa</span>
                        <Money value={totals.expense} className="t-title3" />
                        {prevTotals.expense > 0 && <Delta value={(totals.expense - prevTotals.expense) / prevTotals.expense} inverse />}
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
              <Section2 title="Ritmo di spesa">
                {pace.isLoading ? <CardSkeleton h={64} /> : pace.data ? (
                  <Card>
                    <div className="t-headline">{PACE_TEXT[pace.data.status]}</div>
                    <div className="t-footnote t-label-2" style={{ margin: '4px 0 10px' }}>
                      Al giorno {pace.data.day}: {formatMoney(pace.data.current, { trim: true })}{pace.data.average > 0 && ` · media ${formatMoney(pace.data.average, { trim: true })}`}
                    </div>
                    <ProgressBar value={pace.data.average > 0 ? pace.data.current / pace.data.average : 0} tone={PACE_TONE[pace.data.status]} height={8} aria-label="Spesa rispetto alla media" />
                  </Card>
                ) : <SectionError offline={!online} onRetry={() => pace.refetch()} />}
              </Section2>
            )}

            {offset === 0 && (
              <Section2 title="Previsione fine mese">
                {forecast.isLoading ? <CardSkeleton h={64} /> : forecast.data ? (
                  <Card>
                    <div className="t-footnote t-label-2">Liquidità stimata a fine mese</div>
                    <Money value={forecast.data.projected} colored className="t-title1" />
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
