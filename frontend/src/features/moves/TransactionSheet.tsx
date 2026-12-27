import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Sheet, useSheetControls, blurActive, focusNoScroll, confirmDiscard, haptic, toast, presentSheet, useKeyboard } from '@/native';
import { AmountField, Button, DateField, IconTile, Icon, Section, SelectRow, Segmented, TextField, formatMoney } from '@/ui';
import { api, isFullyOnline } from '@/lib/api';
import { db } from '@/lib/db';
import type { Account, Category } from '@/types/api';
import { pickableCategories, saveMove, saveTransfer, transferCategories, useAccounts, useCategories, useTags } from './data';
import { useQueryClient } from '@tanstack/react-query';
import { createLoan } from '@/features/manage/loanOps';
import { type Move, errMsg, localDay, todayISO } from './model';
import { openAccountPicker, openCategoryPicker, openCurrencyPicker, openTagPicker, rememberCategory, recentCategoryIds } from './pickers';

type Kind = 'expense' | 'income' | 'transfer' | 'loan';

export interface TxSheetProps {
  kind?: Kind;
  /** edit an existing movement */
  editing?: Move;
  accountId?: number;
  toAccountId?: number;
  categoryId?: number;
  /** yyyy-mm-dd */
  date?: string;
  title?: string;
  amount?: number;
  note?: string;
  tagIds?: number[];
  onSaved?: () => void;
}

const LAST_ACC = 'moves.lastAccount';
const numOf = (s: string) => (s === '' ? NaN : parseFloat(s));
const canon = (n: number) => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '');

interface Hist { title: string; categoryId: number; accountId: number; type: string; n: number }

function useHistory() {
  const [hist, setHist] = useState<Hist[]>([]);
  useEffect(() => {
    let live = true;
    db.cachedTransactions.orderBy('transactionDate').reverse().limit(400).toArray().then((rows) => {
      if (!live) return;
      const m = new Map<string, Hist>();
      for (const r of rows) {
        if (!r.title || /^(Trasferimento|Entrata -|Uscita -)/.test(r.title)) continue;
        const k = `${r.type}|${r.title.toLowerCase()}`;
        const h = m.get(k);
        if (h) h.n++; else m.set(k, { title: r.title, categoryId: r.categoryId, accountId: r.accountId, type: r.type, n: 1 });
      }
      setHist([...m.values()]);
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return hist;
}

export function TransactionSheet(p: TxSheetProps) {
  const { dismiss } = useSheetControls();
  const editing = p.editing;
  const isEdit = !!editing;
  const { data: accounts = [] } = useAccounts();
  const { data: cats } = useCategories();
  const { data: tags = [] } = useTags();
  const hist = useHistory();
  const kb = useKeyboard();
  const bodyRef = useRef<HTMLDivElement>(null);

  const initType: Kind = editing ? editing.type : p.kind ?? 'expense';
  const [type, setType] = useState<Kind>(initType);
  const qc = useQueryClient();
  /** category/suggestion kind: a loan is an expense that is later paid back */
  const ek: 'expense' | 'income' = type === 'income' ? 'income' : 'expense';
  const [amount, setAmount] = useState(() => (editing ? canon(editing.originalAmount ?? editing.amount) : p.amount ? canon(p.amount) : ''));
  const [currency, setCurrency] = useState<string | null>(editing?.originalCurrency ?? null);
  const [title, setTitle] = useState(editing?.title ?? p.title ?? '');
  const [note, setNote] = useState(editing?.note ?? p.note ?? '');
  const [categoryId, setCategoryId] = useState<number | null>(editing?.categoryId ?? p.categoryId ?? null);
  const [catTouched, setCatTouched] = useState(!!editing || p.categoryId != null);
  const [accountId, setAccountId] = useState<number | null>(editing?.accountId ?? p.accountId ?? null);
  const [accTouched, setAccTouched] = useState(!!editing || p.accountId != null);
  const [toAccountId, setToAccountId] = useState<number | null>(p.toAccountId ?? null);
  const [toAmount, setToAmount] = useState('');
  const [day, setDay] = useState(editing ? localDay(editing.transactionDate) : p.date ?? todayISO());
  const [tagIds, setTagIds] = useState<number[]>(p.tagIds ?? []);
  const [tagsInit, setTagsInit] = useState(!editing);
  const [busy, setBusy] = useState<'save' | 'more' | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [conv, setConv] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [titleFocus, setTitleFocus] = useState(false);
  const initial = useRef({ amount, title, note, categoryId, accountId, day, tagIds: tagIds.join(',') });

  const account = accounts.find((a) => a.id === accountId);
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const accCur = account?.currency ?? 'EUR';
  const cur = type === 'transfer' || type === 'loan' ? accCur : currency ?? accCur;
  const catList = useMemo(() => (type === 'transfer' ? [] : pickableCategories(cats, ek, editing?.categoryId)), [cats, type, editing]);
  const category = catList.find((c) => c.id === categoryId) ?? (cats ?? []).find((c) => c.id === categoryId);

  // edit: map tag names -> ids once tags are known
  useEffect(() => {
    if (editing && !tagsInit && tags.length) {
      const ids = tags.filter((t) => editing.tags.includes(t.name)).map((t) => t.id);
      setTagIds(ids); initial.current.tagIds = ids.join(','); setTagsInit(true);
    }
  }, [editing, tags, tagsInit]);

  // default account
  useEffect(() => {
    if (accountId != null || !accounts.length) return;
    const last = Number(localStorage.getItem(LAST_ACC));
    const liq = accounts.filter((a) => a.kind !== 'investment');
    const pick = accounts.find((a) => a.id === last) ?? liq.find((a) => /^(contanti|cash)$/i.test(a.name)) ?? liq[0] ?? accounts[0];
    setAccountId(pick.id);
  }, [accounts, accountId]);
  // default destination for transfers
  useEffect(() => {
    if (type !== 'transfer' || toAccountId != null || !accounts.length || accountId == null) return;
    const other = accounts.find((a) => a.id !== accountId && a.kind !== 'investment') ?? accounts.find((a) => a.id !== accountId);
    if (other) setToAccountId(other.id);
  }, [type, accounts, accountId, toAccountId]);
  // default category (valid for the current type)
  useEffect(() => {
    if (type === 'transfer' || !catList.length) return;
    if (categoryId != null && catList.some((c) => c.id === categoryId)) return;
    if (categoryId != null && isEdit) return;
    const recent = recentCategoryIds(ek).map((id) => catList.find((c) => c.id === id)).find(Boolean);
    const pick = recent ?? catList.find((c) => c.name.toLowerCase() === 'altro') ?? catList[0];
    setCategoryId(pick.id); setCatTouched(false);
  }, [type, ek, catList, categoryId, isEdit]);

  // autofocus the amount without Safari scrolling the page (new movement only)
  useLayoutEffect(() => {
    if (isEdit) return;
    const body = bodyRef.current?.parentElement;
    focusNoScroll(bodyRef.current?.querySelector<HTMLElement>('.ui-amount-input') ?? null);
    // While the sheet is still sliding in, its rect is off-screen and native/keyboard's scrollFocusedIntoView
    // scrolls the body down; undo that until the user scrolls on their own.
    let touched = false;
    const mark = () => { touched = true; };
    body?.addEventListener('touchstart', mark, { passive: true });
    const timers = [120, 320, 520, 760].map((d) => window.setTimeout(() => { if (!touched && body && body.scrollTop > 0) body.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, d));
    return () => { timers.forEach(window.clearTimeout); body?.removeEventListener('touchstart', mark); };
  }, [isEdit]);

  // keep the form as tall as the tallest kind seen, so switching tabs doesn't move the amount field
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let max = 0;
    const ro = new ResizeObserver(() => { const h = el.offsetHeight; if (h > max) { max = h; el.style.minHeight = `${h}px`; } });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // live conversion preview
  const num = numOf(amount);
  useEffect(() => {
    setConv(null);
    if (type === 'transfer' || cur === accCur || !(num > 0) || !isFullyOnline()) return;
    const t = window.setTimeout(() => {
      api.currencies.convert(num, cur, accCur).then((r) => setConv(Number(r.data.converted))).catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(t);
  }, [num, cur, accCur, type]);

  const suggestions = useMemo(() => {
    if (type === 'transfer' || type === 'loan') return [];
    const q = title.trim().toLowerCase();
    return hist.filter((h) => h.type === type && h.title.toLowerCase() !== q && (!q || h.title.toLowerCase().includes(q)))
      .sort((a, b) => (b.n - a.n)).slice(0, 5);
  }, [hist, title, type]);

  const dirty = amount !== initial.current.amount || title !== initial.current.title || note !== initial.current.note || categoryId !== initial.current.categoryId && catTouched
    || accountId !== initial.current.accountId && accTouched || day !== initial.current.day || tagIds.join(',') !== initial.current.tagIds;

  const closeAfterPick = (fn: () => unknown) => { blurActive(); fn(); };
  const pickCategory = () => closeAfterPick(() => openCategoryPicker({ type: ek, selectedId: categoryId, onPick: (c: Category) => { setCategoryId(c.id); setCatTouched(true); setErrors((e) => ({ ...e, category: '' })); } }));
  const pickAccount = (which: 'from' | 'to') => closeAfterPick(() => openAccountPicker({
    selectedId: which === 'from' ? accountId : toAccountId, excludeId: type === 'transfer' ? (which === 'from' ? toAccountId : accountId) : undefined,
    title: type === 'transfer' ? (which === 'from' ? 'Da conto' : 'A conto') : 'Conto',
    onPick: (a: Account) => {
      if (which === 'from') { setAccountId(a.id); setAccTouched(true); if (currency === a.currency) setCurrency(null); } else setToAccountId(a.id);
      setErrors((e) => ({ ...e, account: '', toAccount: '' }));
    },
  }));
  const pickTags = () => closeAfterPick(() => openTagPicker(tagIds, setTagIds));

  const applySuggestion = (h: Hist) => {
    haptic('selection');
    setTitle(h.title);
    if (!catTouched && catList.some((c) => c.id === h.categoryId)) setCategoryId(h.categoryId);
    if (!accTouched && accounts.some((a) => a.id === h.accountId)) setAccountId(h.accountId);
  };

  const reset = () => {
    setAmount(''); setTitle(''); setNote(''); setTagIds([]); setToAmount(''); setErrors({}); setSaved(false);
    initial.current = { ...initial.current, amount: '', title: '', note: '', tagIds: '' };
    bodyRef.current?.parentElement?.scrollTo({ top: 0 });
    requestAnimationFrame(() => focusNoScroll(bodyRef.current?.querySelector<HTMLElement>('.ui-amount-input') ?? null));
  };

  const save = async (another: boolean) => {
    if (busy) return;
    const err: Record<string, string> = {};
    if (!(num > 0)) err.amount = 'Inserisci un importo maggiore di zero';
    if (accountId == null) err.account = 'Scegli un conto';
    if (type === 'loan' && !title.trim()) err.title = 'Indica a chi o per cosa';
    if (type === 'transfer') {
      if (toAccountId == null) err.toAccount = 'Scegli il conto di destinazione';
      else if (toAccountId === accountId) err.toAccount = 'Scegli un conto diverso';
    } else if (categoryId == null) err.category = 'Scegli una categoria';
    setErrors(err);
    if (Object.keys(err).length) { haptic('error'); bodyRef.current?.parentElement?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    setBusy(another ? 'more' : 'save');
    blurActive();
    try {
      let offline: boolean;
      if (type === 'loan') {
        const r = await createLoan({ title: title.trim(), note: note.trim() || title.trim(), amount: num, currency: accCur, fromAccountId: accountId!, categoryId: categoryId!, loanDate: new Date(day).toISOString() });
        offline = r.queued;
        void qc.invalidateQueries();
      } else if (type === 'transfer') {
        const tc = transferCategories(cats);
        if (!tc.expense || !tc.income) { toast.error('Categorie del giroconto non trovate'); setBusy(null); return; }
        const to = numOf(toAmount);
        ({ offline } = await saveTransfer({ fromAccount: account!, toAccount: toAccount!, amount: num, toAmount: to > 0 ? to : undefined, note: note.trim() || undefined, day, cats: { expense: tc.expense, income: tc.income } }));
      } else {
        const finalTitle = title.trim() || category?.name || (type === 'income' ? 'Entrata' : 'Uscita');
        ({ offline } = await saveMove({
          id: editing && !editing.pending ? editing.id : undefined, type, amount: num, currency: cur, title: finalTitle, note: note.trim() || undefined,
          categoryId: categoryId!, accountId: accountId!, day, keepDate: editing && day === localDay(editing.transactionDate) ? editing.transactionDate : undefined,
          tagIds, prevTagIds: editing ? tags.filter((t) => editing.tags.includes(t.name)).map((t) => t.id) : [],
        }));
        if (categoryId != null) rememberCategory(ek, categoryId);
      }
      if (accountId != null) localStorage.setItem(LAST_ACC, String(accountId));
      haptic('success');
      if (offline) toast('Salvato offline', { kind: 'offline' }); else toast.success(isEdit ? 'Modifiche salvate' : type === 'loan' ? 'Prestito creato' : 'Movimento salvato');
      setSaved(true);
      p.onSaved?.();
      if (another && !isEdit) { setBusy(null); reset(); } else dismiss();
    } catch (e) {
      toast.error(errMsg(e, 'Impossibile salvare il movimento'));
      setBusy(null);
    }
  };

  const catRow = category
    ? <SelectRow label="Categoria" value={category.name} leading={<IconTile icon={category.icon || 'Tag'} color={category.color} seed={category.id} />} onPress={pickCategory} error={errors.category} />
    : <SelectRow label="Categoria" placeholder="Scegli" leading={<IconTile icon="Tag" color="gray" />} onPress={pickCategory} error={errors.category} />;
  const accLeading = (a?: Account) => <IconTile icon={a?.icon || 'Wallet'} color="blue" seed={a?.id} />;
  const label = type === 'transfer' ? 'Giroconto' : type === 'loan' ? 'Prestito' : type === 'income' ? 'Entrata' : 'Spesa';
  const crossCurrency = type === 'transfer' && !!toAccount && !!account && toAccount.currency !== account.currency;
  const amountHint = type === 'transfer' ? undefined : conv != null ? `≈ ${formatMoney(conv, { currency: accCur })}` : cur !== accCur ? (isFullyOnline() ? 'Calcolo del cambio…' : 'Verrà convertito alla sincronizzazione') : undefined;

  return (
    <Sheet
      detent="large"
      title={isEdit ? 'Modifica movimento' : type === 'transfer' ? 'Nuovo giroconto' : 'Nuovo movimento'}
      aria-label={`${isEdit ? 'Modifica' : 'Nuovo'} movimento: ${label}`}
      onDismissAttempt={async () => (saved || !dirty ? true : await confirmDiscard())}
      footer={
        <div className="mv-foot">
          {!isEdit && <Button variant="tinted" loading={busy === 'more'} disabled={!!busy} onClick={() => save(true)} aria-label="Salva e aggiungi altro" onPointerDown={(e) => e.preventDefault()}>Salva e nuovo</Button>}
          <Button loading={busy === 'save'} disabled={!!busy} onClick={() => save(false)} onPointerDown={(e) => e.preventDefault()}>{isEdit ? 'Salva modifiche' : type === 'loan' ? 'Crea prestito' : 'Salva'}</Button>
        </div>
      }
    >
      <div ref={bodyRef} className="mv-form" data-kb={kb.open || undefined}>
        {!isEdit && type !== 'transfer' && (
          <div className="mv-seg" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
          <Segmented aria-label="Tipo di movimento" value={type} onChange={(v) => { setType(v as Kind); setErrors({}); if (!amount && document.activeElement?.closest('.ui-amount-input') == null) requestAnimationFrame(() => focusNoScroll(bodyRef.current?.querySelector<HTMLElement>('.ui-amount-input') ?? null)); }}
            options={[{ value: 'expense', label: 'Spesa' }, { value: 'income', label: 'Entrata' }, { value: 'loan', label: 'Prestito' }]} />
          </div>
        )}
        <AmountField className="mv-amount" value={amount} onChange={(c) => { setAmount(c); if (errors.amount) setErrors((e) => ({ ...e, amount: '' })); }}
          currency={cur} sign={type === 'transfer' ? 'neutral' : ek} error={errors.amount} hint={amountHint}
          onCurrencyPress={type === 'transfer' || type === 'loan' ? undefined : () => closeAfterPick(() => openCurrencyPicker(cur, (c) => setCurrency(c === accCur ? null : c)))} />

        {type !== 'transfer' && (
          <div className="mv-title-block">
            <TextField data-f="title" value={title} onChange={setTitle} placeholder={type === 'loan' ? 'A chi / per cosa (es. Marco)' : category?.name ? `Titolo (es. ${category.name})` : 'Titolo'} enterKeyHint="next" autoCapitalize="sentences"
              autoComplete="off" clearable maxLength={80} onFocus={() => setTitleFocus(true)} onBlur={() => setTitleFocus(false)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); focusNoScroll(bodyRef.current?.querySelector<HTMLElement>('[data-f=note]') ?? null); } }} />
            <div className="mv-sugg" aria-label="Suggerimenti titolo" data-active={titleFocus || undefined}>
              {suggestions.map((h) => (
                <button key={h.title} type="button" className="mv-sugg-chip t-subhead pressable" onPointerDown={(e) => e.preventDefault()} onClick={() => applySuggestion(h)}>{h.title}</button>
              ))}
            </div>
          </div>
        )}

        <Section>
          {type !== 'transfer' && catRow}
          <SelectRow label={type === 'transfer' ? 'Da conto' : 'Conto'} value={account?.name} placeholder="Scegli" leading={accLeading(account)} onPress={() => pickAccount('from')} error={errors.account} />
          {type === 'transfer' && <SelectRow label="A conto" value={toAccount?.name} placeholder="Scegli" leading={accLeading(toAccount)} onPress={() => pickAccount('to')} error={errors.toAccount} />}
          <DateField value={day} onChange={(v) => v && setDay(v)} label="Data" max="2100-12-31" />
          {type !== 'transfer' && type !== 'loan' && (
            <SelectRow label="Tag" value={tagIds.length ? tags.filter((t) => tagIds.includes(t.id)).map((t) => t.name).join(', ') : undefined} placeholder="Nessuno"
              leading={<IconTile icon="Hash" color="purple" />} onPress={pickTags} />
          )}
        </Section>
        {(errors.account || errors.toAccount || errors.category || errors.title) && <p className="t-footnote t-negative mv-err" role="alert">{errors.title || errors.category || errors.account || errors.toAccount}</p>}

        {crossCurrency && (
          <AmountField className="mv-amount-2" label={`Importo ricevuto in ${toAccount!.currency}`} value={toAmount} onChange={setToAmount} currency={toAccount!.currency} sign="neutral"
            hint="Lascia vuoto per usare il cambio del giorno" />
        )}

        <TextField data-f="note" value={note} onChange={setNote} placeholder={type === 'transfer' ? 'Nota (opzionale)' : 'Nota'} enterKeyHint="done" autoCapitalize="sentences" clearable
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); blurActive(); } }} />
        {isEdit && editing?.pending && <p className="t-footnote t-label-2 mv-err"><Icon name="WifiOff" size={13} /> In coda offline: verrà inviato alla prossima sincronizzazione.</p>}
      </div>
    </Sheet>
  );
}

export function openTransaction(opts: TxSheetProps = {}) {
  return presentSheet(<TransactionSheet {...opts} />);
}
