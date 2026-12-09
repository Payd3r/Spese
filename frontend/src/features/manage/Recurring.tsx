import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNav, presentSheet, haptic } from '@/app';
import { Page, NavBar, Section, Row, IconTile, IconButton, Money, SkeletonRows, EmptyState, Banner, Button } from '@/ui';
import { useRecurring, useCategories, useAccounts, refreshAll, errMsg, type Recurring as Rec } from './data';
import { RecurringFormSheet, FREQ_LABEL, monthName } from './RecurringFormSheet';

const monthly = (r: Rec) => (r.frequency === 'monthly' ? r.amount : r.frequency === 'quarterly' ? r.amount / 3 : r.amount / 12);

export default function Recurring() {
  const nav = useNav();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useRecurring();
  const { data: cats = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();
  const total = useMemo(() => (data || []).filter((r) => r.active).reduce((s, r) => s + monthly(r), 0), [data]);
  const add = () => { haptic('light'); presentSheet(<RecurringFormSheet />); };
  const when = (r: Rec) => `${FREQ_LABEL[r.frequency]} · il ${r.dayOfMonth}${r.frequency === 'yearly' ? ` ${monthName(r.startMonth).toLowerCase()}` : ''}`;

  return (
    <Page onRefresh={() => refreshAll(qc)}>
      <NavBar title="Ricorrenti" back={{ label: 'Altro', onClick: () => nav.pop() }} trailing={<IconButton icon="Plus" label="Nuova ricorrente" onClick={add} />} />
      <div className="mg-pad">
        {isLoading && <SkeletonRows count={4} />}
        {error && !data && <Banner tone="negative" title="Impossibile caricare le ricorrenti" message={errMsg(error)} action={<Button size="small" variant="tinted" onClick={() => refetch()}>Riprova</Button>} />}
        {data && data.length === 0 && <EmptyState icon="Repeat" title="Nessuna spesa ricorrente" message="Affitto, abbonamenti, rate: aggiungile per avere previsioni più precise." action={<Button onClick={add}>Nuova ricorrente</Button>} />}
        {data && data.length > 0 && (
          <>
            <div className="mg-sum"><span className="t-subhead t-label-2">Totale mensile</span><span className="t-title2"><Money value={total} /></span></div>
            <Section footer="Il totale mensile conta solo le ricorrenti attive; trimestrali e annuali sono ripartite sui mesi.">
              {data.map((r) => {
                const c = cats.find((x) => x.id === r.categoryId);
                const a = accounts.find((x) => x.id === r.accountId);
                return (
                  <Row key={r.id} leading={<IconTile icon={c?.icon || 'Repeat'} color={c?.color} seed={c?.id ?? r.id} />}
                    title={r.title} subtitle={`${r.active ? '' : 'In pausa · '}${when(r)}${a ? ` · ${a.name}` : ''}`}
                    value={<span style={{ opacity: r.active ? 1 : 0.5 }}><Money value={r.amount} /></span>}
                    accessory="chevron"
                    onClick={() => presentSheet(<RecurringFormSheet item={r} />)} />
                );
              })}
            </Section>
          </>
        )}
      </div>
    </Page>
  );
}
