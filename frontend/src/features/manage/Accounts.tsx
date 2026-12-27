import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNav, useLongPressMenu, useIsDesktop, presentSheet, haptic } from '@/app';
import { Page, NavBar, Section, Row, IconTile, IconButton, Money, SkeletonRows, EmptyState, Banner, Button, formatMoney } from '@/ui';
import type { Account } from '@/types/api';
import { useAccounts, refreshAll, errMsg } from './data';
import { AccountFormSheet } from './AccountFormSheet';
import { ReconcileSheet } from './ReconcileSheet';
import { deleteAccount } from './accountOps';

function AccountRow({ a }: { a: Account }) {
  const qc = useQueryClient();
  const lp = useLongPressMenu(() => [
    { label: 'Modifica', icon: 'Pencil', onSelect: () => presentSheet(<AccountFormSheet account={a} />) },
    { label: 'Riconcilia saldo', icon: 'Scale', onSelect: () => presentSheet(<ReconcileSheet account={a} />) },
    { label: 'Elimina', icon: 'Trash2', destructive: true, onSelect: () => { void deleteAccount(a, qc); } },
  ]);
  return (
    <Row {...lp} leading={<IconTile icon={a.icon || 'Wallet'} color="blue" seed={a.id} />}
      title={a.name} subtitle={a.currency}
      value={<Money value={a.balance ?? 0} currency={a.currency} />}
      aria-label={`${a.name}, saldo ${formatMoney(a.balance ?? 0, { currency: a.currency })}`}
      accessory="chevron" onClick={() => presentSheet(<AccountFormSheet account={a} />)} />
  );
}

export default function Accounts() {
  const nav = useNav();
  const isDesktop = useIsDesktop();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useAccounts();
  const groups = useMemo(() => {
    const l = data || [];
    return { liq: l.filter((a) => a.kind !== 'investment'), inv: l.filter((a) => a.kind === 'investment') };
  }, [data]);
  const total = useMemo(() => (data || []).filter((a) => a.kind !== 'investment' && a.currency === 'EUR').reduce((s, a) => s + (a.balance || 0), 0), [data]);
  const add = () => { haptic('light'); presentSheet(<AccountFormSheet />); };

  return (
    <Page className="mg-page" onRefresh={() => refreshAll(qc)}>
      <NavBar title="Conti" back={isDesktop ? undefined : { label: 'Altro', onClick: () => nav.pop() }}
        trailing={<IconButton icon="Plus" label="Nuovo conto" onClick={add} />} />
      <div className="mg-pad">
        {isLoading && <SkeletonRows count={4} />}
        {error && !data && <Banner tone="negative" title="Impossibile caricare i conti" message={errMsg(error)} action={<Button size="small" variant="tinted" onClick={() => refetch()}>Riprova</Button>} />}
        {data && data.length === 0 && <EmptyState icon="Wallet" title="Nessun conto" action={<Button onClick={add}>Nuovo conto</Button>} />}
        {groups.liq.length > 0 && (
          <Section title="Liquidità">
            {groups.liq.map((a) => <AccountRow key={a.id} a={a} />)}
          </Section>
        )}
        {groups.inv.length > 0 && <Section title="Investimenti">{groups.inv.map((a) => <AccountRow key={a.id} a={a} />)}</Section>}
      </div>
    </Page>
  );
}
