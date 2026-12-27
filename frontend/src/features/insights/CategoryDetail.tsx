import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { nav } from '@/app';
import { useOnline } from '@/native';
import { BarChart, Button, Card, EmptyState, IconTile, Money, NavBar, Page, Row, Section, formatDate, formatMoney, toISODate } from '@/ui';
import './insights.css';
import { MONTH_SHORT, dayKey, type Tx } from './model';
import { CardSkeleton, OfflineNote, SectionError, Section2, openMoves } from './parts';
import { useCategories, useSummary, useTransactions } from './queries';

/** /insights/category/:id[?type=income|expense] — 12-month trend + biggest movements. */
export default function CategoryDetail({ params, query }: { params: Record<string, string>; query: URLSearchParams }) {
  const id = Number(params.id);
  const qc = useQueryClient();
  const online = useOnline();
  const type = query?.get('type') === 'income' ? 'income' : 'expense';

  const { start, end, months } = useMemo(() => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    return {
      start: toISODate(first), end: toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
      months: Array.from({ length: 12 }, (_, i) => new Date(first.getFullYear(), first.getMonth() + i, 1)),
    };
  }, []);

  const txq = useTransactions(start, end, { categoryId: id });
  const sum = useSummary(start, end, start, id); // totali mensili convertiti in valuta base
  const cats = useCategories();
  const cat = cats.data?.find((c) => c.id === id);
  const list = useMemo(() => (txq.data ?? []).filter((t) => t.categoryId === id), [txq.data, id]);
  const first: Tx | undefined = list[0];
  const name = cat?.name ?? first?.categoryName ?? 'Categoria';

  const calc = useMemo(() => {
    const by = new Map((sum.data?.monthly ?? []).map((m) => [m.key, m]));
    const per = months.map((d) => {
      const m = by.get(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      return { label: MONTH_SHORT[d.getMonth()], value: (type === 'income' ? m?.income : m?.expense) ?? 0 };
    });
    const total = per.reduce((n, p) => n + p.value, 0);
    const active = per.filter((p) => p.value > 0).length;
    const top = [...list].sort((a, b) => b.amount - a.amount).slice(0, 10);
    return { per, total, avg: active ? total / active : 0, top };
  }, [list, months, sum.data, type]);

  return (
    <Page className="ins-cat-page" onRefresh={() => qc.refetchQueries({ queryKey: ['insights'] })} aria-label={`Dettaglio ${name}`}>
        <NavBar title={name} large={false} back={{ label: 'Analisi', onClick: () => nav.pop() }} />
        {!online && <div className="ins-pad" style={{ margin: '12px 0' }}><OfflineNote /></div>}
        {txq.isLoading ? (
          <div className="ins-pad ins-row-gap" style={{ paddingTop: 12 }}><CardSkeleton h={170} /><CardSkeleton h={200} /></div>
        ) : txq.isError && !txq.data ? (
          <div className="ins-pad" style={{ paddingTop: 12 }}><SectionError offline={!online} onRetry={() => txq.refetch()} /></div>
        ) : list.length === 0 ? (
          <div className="ins-pad" style={{ paddingTop: 12 }}><Card><EmptyState icon="BarChart3" title="Nessun movimento" /></Card></div>
        ) : (
          <div className="ins-cat-detail">
            <div style={{ paddingTop: 12 }}>
              <Section2 title="Ultimi 12 mesi">
                <Card>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                    <IconTile icon={cat?.icon || first?.categoryIcon || 'Tag'} color={cat?.color ?? first?.categoryColor} seed={id} />
                    <div style={{ minWidth: 0 }}>
                      <Money value={calc.total} currency={sum.data?.currency} className="t-title2" />
                      <div className="t-footnote t-label-2">media {formatMoney(calc.avg, { currency: sum.data?.currency, trim: true })} / mese attivo</div>
                    </div>
                  </div>
                  <BarChart data={calc.per} height={120} tone={type === 'income' ? 'positive' : 'accent'} highlight={11}
                    format={(v) => formatMoney(v, { trim: true })} aria-label={`Trend mensile ${name}`} />
                </Card>
              </Section2>
            </div>
            <div>
              <Section title="Movimenti principali">
                {calc.top.map((t) => (
                  <Row key={t.id} title={t.title} subtitle={formatDate(dayKey(t) + 'T12:00:00', { day: 'numeric', month: 'short', year: 'numeric' })}
                    value={<Money value={t.amount} currency={t.accountCurrency} />} accessory="chevron" onClick={() => nav.push(`/moves/${t.id}`)} />
                ))}
              </Section>
              <div className="ins-pad" style={{ marginBottom: 24 }}>
                <Button variant="tinted" fullWidth onClick={() => openMoves({ categoryId: id, startDate: start, endDate: end, type })}>Vedi tutti i movimenti</Button>
              </div>
            </div>
          </div>
        )}
    </Page>
  );
}
