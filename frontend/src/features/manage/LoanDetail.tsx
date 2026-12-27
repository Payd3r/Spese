import { useQueryClient } from '@tanstack/react-query';
import { useNav, useRoute, presentSheet, confirm, confirmDestructive, toast, haptic } from '@/app';
import { Page, NavBar, Section, Row, Money, ProgressBar, Badge, Button, Skeleton, Banner, EmptyState, IconTile, formatDate } from '@/ui';
import { useLoanDetail, refreshAll, errMsg } from './data';
import { loanTitle } from './kit';
import { closeLoan, deleteLoan } from './loanOps';
import { RepaymentSheet } from './RepaymentSheet';

export default function LoanDetail() {
  const nav = useNav();
  const qc = useQueryClient();
  const { params } = useRoute();
  const id = Number(params.id);
  const { data: loan, isLoading, error, refetch } = useLoanDetail(id);
  const back = { label: 'Prestiti', onClick: () => nav.pop() };

  if (isLoading) return <Page className="mg-page"><NavBar title="Prestito" large={false} back={back} /><div className="mg-pad"><Skeleton height={120} radius={14} /><Skeleton height={180} radius={14} /></div></Page>;
  if (!loan) return (
    <Page className="mg-page"><NavBar title="Prestito" large={false} back={back} />
      <div className="mg-pad"><Banner tone="negative" title="Prestito non disponibile" message={errMsg(error, 'Non trovato')} action={<Button size="small" variant="tinted" onClick={() => refetch()}>Riprova</Button>} /></div>
    </Page>
  );

  const remaining = Math.max(0, loan.amount - (loan.totalRepaid || 0));
  const active = loan.status === 'active';

  const close = async () => {
    const extra = remaining > 0 ? `Restano ${remaining.toFixed(2)} ${loan.currency} non rientrati: diventeranno una spesa reale.` : undefined;
    if (!(await confirm({ title: 'Chiudere il prestito?', message: extra, confirmLabel: 'Chiudi prestito' }))) return;
    try {
      const r = await closeLoan(loan);
      haptic('success');
      if (r.queued) toast('Chiusura salvata offline', { kind: 'offline' }); else toast.success(r.message ? `Prestito chiuso. ${r.message}` : 'Prestito chiuso');
      await refreshAll(qc);
    } catch (e) { haptic('error'); toast.error(errMsg(e, 'Impossibile chiudere il prestito')); }
  };
  const remove = async () => {
    if (!(await confirmDestructive({ title: 'Eliminare il prestito?', message: 'Verranno eliminati anche i rientri collegati. L\'operazione non si può annullare.', label: 'Elimina prestito' }))) return;
    try {
      const r = await deleteLoan(loan);
      haptic('success');
      if (r.queued) toast('Eliminazione salvata offline', { kind: 'offline' }); else toast.success('Prestito eliminato');
      nav.pop();
      await refreshAll(qc);
    } catch (e) { haptic('error'); toast.error(errMsg(e, 'Impossibile eliminare il prestito')); }
  };

  return (
    <Page className="mg-page" onRefresh={() => refreshAll(qc)}>
      <NavBar title={loanTitle(loan)} large={false} back={back} />
      <div className="mg-pad">
        <div className="mg-hero">
          <span className="t-footnote t-label-2">{active ? 'Ancora da rientrare' : 'Prestito chiuso'}</span>
          <Money value={active ? remaining : loan.amount} currency={loan.currency} hero />
          <span className="t-subhead t-label-2">su {<Money value={loan.amount} currency={loan.currency} />}, rientrati <Money value={loan.totalRepaid || 0} currency={loan.currency} /></span>
          <div style={{ width: '100%', marginTop: 8 }}><ProgressBar value={loan.amount ? (loan.totalRepaid || 0) / loan.amount : 0} tone="positive" height={8} aria-label="Rientrato" /></div>
        </div>
        {loan.isPending && <Banner tone="warning" title="In attesa di sincronizzazione" message="Le modifiche verranno inviate al ritorno online." />}
        {active && <Button onClick={() => presentSheet(<RepaymentSheet loan={loan} />)}>Aggiungi rientro</Button>}
        <Section title="Dettagli">
          <Row title="Stato" value={<Badge tone={active ? 'accent' : 'neutral'}>{active ? 'Attivo' : 'Chiuso'}</Badge>} />
          <Row title="Conto" value={loan.fromAccountName ?? '—'} />
          <Row title="Categoria" value={loan.categoryName ?? '—'} />
          <Row title="Data" value={formatDate(loan.loanDate)} />
        </Section>
        <Section title="Rientri">
          {loan.repayments.length === 0
            ? <Row title="Nessun rientro ancora" />
            : loan.repayments.map((r) => (
              <Row key={r.id} leading={<IconTile icon="ArrowDownLeft" color="green" />} title={r.description || 'Rientro'}
                subtitle={<>{formatDate(r.repaymentDate)}{r.toAccountName ? ` · ${r.toAccountName}` : ''}{r.isPending && <> · <span className="mg-pill-pending">In coda</span></>}</>}
                value={<Money value={r.amount} currency={r.currency} sign="always" colored />} />
            ))}
        </Section>
        <Section>
          {active && <Row title="Chiudi prestito" accessory="chevron" onClick={close} />}
          <Row title="Elimina prestito" destructive onClick={remove} />
        </Section>
      </div>
    </Page>
  );
}
