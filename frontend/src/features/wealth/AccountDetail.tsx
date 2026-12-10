import './wealth.css';
import { useQuery } from '@tanstack/react-query';
import { useNav, useRoute, useOnline } from '@/app';
import { Page, NavBar, Section, Row, Button, IconTile, Money, Skeleton, SkeletonRows, EmptyState, Banner, Badge, formatDayRelative, formatMoney } from '@/ui';
import { api } from '@/lib/api';
import { MetricInfo } from '@/features/metrics/MetricInfo';
import { openReconcile } from './ReconcileSheet';
import { useInvalidateWealth, type WealthAccount } from './data';

interface Tx {
  id: number; title: string; amount: number; type: 'income' | 'expense'; transactionDate: string;
  categoryName: string; categoryIcon?: string | null; categoryColor?: string | null; accountCurrency?: string; tags?: string[];
}

export default function AccountDetail() {
  const { params } = useRoute();
  const id = Number(params.id);
  const nav = useNav();
  const online = useOnline();
  const invalidate = useInvalidateWealth();

  const acc = useQuery({
    queryKey: ['wealth', 'account', id],
    queryFn: async () => { const d = (await api.accounts.getOne(id)).data; return (d.account ?? d) as WealthAccount; },
    staleTime: 30_000, retry: 1,
  });
  const txs = useQuery({
    queryKey: ['wealth', 'account', id, 'txs'],
    queryFn: async () => ((await api.transactions.getAll({ accountId: id, limit: 40, includeLoans: true })).data.transactions ?? []) as Tx[],
    staleTime: 30_000, retry: 1,
  });

  const refresh = async () => { await invalidate(); await Promise.all([acc.refetch(), txs.refetch()]); };
  const a = acc.data;
  const cur = a?.currency ?? 'EUR';

  // group by day
  const groups: Array<{ day: string; items: Tx[] }> = [];
  for (const t of txs.data ?? []) {
    const day = formatDayRelative(t.transactionDate);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(t); else groups.push({ day, items: [t] });
  }

  return (
    <Page tabbar onRefresh={refresh} aria-label="Dettaglio conto">
      <NavBar title={a?.name ?? 'Conto'} subtitle={a ? (a.kind === 'investment' ? 'Conto investimenti' : 'Conto liquidità') : undefined} large back={{ label: 'Patrimonio', onClick: () => nav.pop() }} />
      {!online && <Banner className="wl-banner" tone="warning" title="Sei offline" message="Mostro gli ultimi dati disponibili." />}

      {acc.isError && !a ? (
        <EmptyState icon="WifiOff" title="Conto non caricato" message="Controlla la connessione e riprova." action={<Button variant="tinted" size="medium" onClick={() => acc.refetch()}>Riprova</Button>} />
      ) : (
        <>
          <section className="wl-hero" aria-label="Saldo">
            <div className="t-footnote t-label-2">{a?.kind === 'investment' ? 'Capitale versato' : 'Saldo'} <MetricInfo metric="accountBalance" /></div>
            {a ? <Money hero value={a.balance} currency={cur} /> : <Skeleton width={220} height={52} radius={12} />}
            <div className="wl-hero-actions">
              <Button variant="tinted" size="medium" disabled={!a || !online} onClick={() => a && openReconcile(a.id, { name: a.name, currency: a.currency, balance: a.balance })}>Riconcilia saldo</Button>
            </div>
          </section>

          <Section title="Movimenti recenti" list={false}>
            {txs.isLoading ? <div className="ui-list"><SkeletonRows count={5} /></div>
              : txs.isError ? <EmptyState icon="WifiOff" title="Movimenti non caricati" message="Tira giù per riprovare." />
              : groups.length === 0 ? <EmptyState icon="Receipt" title="Nessun movimento" message="Questo conto non ha ancora movimenti." />
              : groups.map((g) => (
                <div key={g.day} style={{ marginBottom: 16 }}>
                  <div className="t-footnote t-label-2" style={{ padding: '0 16px 6px' }}>{g.day}</div>
                  <div className="ui-list" role="list">
                    {g.items.map((t) => (
                      <Row key={t.id} leading={<IconTile icon={t.categoryIcon || 'Tag'} color={t.categoryColor} seed={t.categoryName} />}
                        title={t.title} subtitle={t.categoryName} accessory="chevron"
                        value={<Money value={t.type === 'income' ? t.amount : -t.amount} currency={t.accountCurrency ?? cur} colored={t.type === "income"} sign="auto" style={t.type === "income" ? undefined : { color: "var(--label)" }} />}
                        aria-label={`${t.title}, ${formatMoney(t.type === 'income' ? t.amount : -t.amount, { currency: t.accountCurrency ?? cur })}`}
                        onClick={() => nav.push(`/moves/${t.id}`, { from: 'wealth' })} />
                    ))}
                  </div>
                </div>
              ))}
          </Section>
          {txs.data && txs.data.length >= 40 && <div className="t-footnote t-label-2" style={{ textAlign: 'center', paddingBottom: 16 }}><Badge>Ultimi 40 movimenti</Badge></div>}
        </>
      )}
    </Page>
  );
}
