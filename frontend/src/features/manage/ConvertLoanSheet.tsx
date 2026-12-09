import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSheetControls, toast, haptic, confirm } from '@/app';
import { TextField, SearchField, Section, Row, Money, SelectRow, IconTile, EmptyState, Spinner, Field, formatDate } from '@/ui';
import type { Transaction } from '@/types/api';
import { api, isFullyOnline } from '@/lib/api';
import { isVisibleTransactionCategory, sortCategoriesByUsage } from '@/lib/cacheManager';
import { FormSheet, pickOption, OfflineNotice } from './kit';
import { useCategories, refreshAll, errMsg } from './data';

/** Convert an existing expense into a loan (admin-protected endpoint: credentials are asked, never stored). */
export function ConvertLoanSheet() {
  const qc = useQueryClient();
  const { dismiss } = useSheetControls();
  const { data: cats = [] } = useCategories();
  const online = isFullyOnline();
  const [creds, setCreds] = useState({ username: '', password: '' });
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [credErr, setCredErr] = useState('');
  const [txs, setTxs] = useState<Transaction[] | null>(null);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [tried, setTried] = useState(false);

  const expense = useMemo(() => sortCategoriesByUsage(cats.filter((c) => c.type === 'expense' && isVisibleTransactionCategory(c))), [cats]);
  const category = expense.find((c) => c.id === (categoryId ?? expense.find((c2) => c2.name.toLowerCase() === 'altro')?.id ?? expense[0]?.id));

  useEffect(() => {
    if (!unlocked) return;
    api.transactions.getAll({ type: 'expense', limit: 200, offset: 0 })
      .then((r) => setTxs((r.data.transactions || []).filter((t: Transaction) => t.categoryExcludeFromTotals !== true)))
      .catch((e) => { toast.error(errMsg(e)); setTxs([]); });
  }, [unlocked]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (txs || []).filter((t) => !s || [t.title, t.note, t.categoryName, t.accountName].some((x) => x?.toLowerCase().includes(s))).slice(0, 60);
  }, [txs, q]);
  const sel = txs?.find((t) => t.id === selected);

  const unlock = async () => {
    setTried(true);
    if (!creds.username || !creds.password) { haptic('error'); setCredErr('Inserisci utente e password'); return; }
    setBusy(true); setCredErr('');
    try { await api.loans.adminValidate(creds); haptic('success'); setUnlocked(true); setTried(false); }
    catch (e) { haptic('error'); setCredErr(errMsg(e, 'Credenziali non valide')); }
    setBusy(false);
  };
  const convert = async () => {
    setTried(true);
    if (!sel || !title.trim() || !category) { haptic('error'); return; }
    if (!(await confirm({ title: 'Convertire in prestito?', message: `"${sel.title}" diventerà un prestito senza creare un nuovo movimento.`, confirmLabel: 'Converti' }))) return;
    setBusy(true);
    try {
      await api.loans.adminConvertFromTransaction({ ...creds, transactionId: sel.id, categoryId: category.id, title: title.trim(), note: title.trim() });
      haptic('success'); toast.success('Movimento convertito in prestito');
      await refreshAll(qc); dismiss();
    } catch (e) { haptic('error'); toast.error(errMsg(e)); setBusy(false); }
  };

  return (
    <FormSheet noForm title="Converti in prestito" dirty={!!(creds.username || creds.password || selected)} saving={busy} canSave={online}
      saveLabel={unlocked ? 'Converti in prestito' : 'Sblocca'} onSave={unlocked ? convert : unlock}>
      {!online && <OfflineNotice>La conversione richiede la connessione.</OfflineNotice>}
      {!unlocked ? (
        <>
          <p className="t-subhead t-label-2">Operazione riservata: inserisci le credenziali amministratore per continuare.</p>
          <TextField label="Utente" value={creds.username} onChange={(v) => setCreds({ ...creds, username: v })} autoComplete="off" autoCapitalize="none" autoCorrect="off" enterKeyHint="next" error={tried && !creds.username ? 'Obbligatorio' : undefined} />
          <TextField label="Password" type="password" value={creds.password} onChange={(v) => setCreds({ ...creds, password: v })} autoComplete="off" enterKeyHint="go" error={credErr || (tried && !creds.password ? 'Obbligatoria' : undefined)} />
        </>
      ) : (
        <>
          <Field label="Movimento da convertire">
            <SearchField value={q} onChange={setQ} placeholder="Cerca spesa" />
          </Field>
          {txs === null ? <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}><Spinner label="Carico movimenti" /></div>
            : list.length === 0 ? <EmptyState icon="Search" title="Nessuna spesa trovata" />
            : (
              <Section>
                {list.map((t) => (
                  <Row key={t.id} title={t.title} subtitle={`${formatDate(t.transactionDate)} · ${t.accountName ?? ''}`} value={<Money value={t.amount} currency={t.accountCurrency} />}
                    accessory={t.id === selected ? 'check' : undefined} onClick={() => { haptic('selection'); setSelected(t.id); setTitle(t.note || t.title || ''); }} />
                ))}
              </Section>
            )}
          {sel && (
            <>
              <TextField label="Titolo prestito" value={title} onChange={setTitle} maxLength={80} error={tried && !title.trim() ? 'Inserisci un titolo' : undefined} />
              <Section>
                <SelectRow label="Categoria finale" value={category?.name} leading={category ? <IconTile icon={category.icon || 'Tag'} color={category.color} seed={category.id} /> : undefined}
                  onPress={async () => { const v = await pickOption({ title: 'Categoria finale', selected: category?.id, options: expense.map((c) => ({ value: c.id, label: c.name, icon: c.icon, color: c.color })) }); if (typeof v === 'number') setCategoryId(v); }} />
              </Section>
            </>
          )}
          {tried && !sel && <p role="alert" className="t-footnote t-negative">Seleziona un movimento</p>}
        </>
      )}
    </FormSheet>
  );
}
