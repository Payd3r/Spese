import { toast, copyText, actionSheet, confirmDestructive, type ActionItem } from '@/native';
import { nav } from '@/app';
import { Icon } from '@/ui';
import { api } from '@/lib/api';
import { deleteWithUndo, setCategory, tagIdsFromNames } from './data';
import { type Move, errMsg } from './model';
import { openCategoryPicker, openBulkTags } from './pickers';
import { openTransaction } from './TransactionSheet';

const ic = (name: string) => <Icon name={name} size={18} />;

export function editMove(m: Move) {
  if (m.pending) { toast('In attesa di sincronizzazione: modificabile dopo l’invio'); return; }
  openTransaction({ editing: m });
}

export function duplicateMove(m: Move) {
  openTransaction({
    kind: m.type, accountId: m.accountId, categoryId: m.categoryId, title: m.title, note: m.note,
    amount: m.originalAmount ?? m.amount, tagIds: tagIdsFromNames(m.tags),
  });
}

export function changeCategory(moves: Move[], after?: () => void) {
  const types = new Set(moves.map((m) => m.type));
  if (types.size > 1) { toast('Seleziona solo spese o solo entrate per cambiare categoria'); return; }
  openCategoryPicker({
    type: moves[0].type, title: 'Cambia categoria',
    onPick: async (c) => {
      try {
        const { offline } = await setCategory(moves, c.id);
        if (offline) toast('Salvato offline', { kind: 'offline' }); else toast.success('Categoria aggiornata');
        after?.();
      } catch (e) { toast.error(errMsg(e, 'Impossibile cambiare la categoria')); }
    },
  });
}

export function tagMoves(moves: Move[], after?: () => void) {
  const real = moves.filter((m) => !m.pending);
  if (!real.length) { toast('Movimenti in attesa di sincronizzazione'); return; }
  openBulkTags(real, after);
}

export const copyAmount = (m: Move) => copyText(String(Math.abs(m.amount)).replace('.', ','), 'Importo copiato');
export const copyTitle = (m: Move) => copyText(m.title, 'Titolo copiato');

export function removeMoves(moves: Move[], onDone?: () => void) { deleteWithUndo(moves, onDone); }

export async function confirmRemove(m: Move, onDone?: () => void) {
  if (await confirmDestructive({ title: 'Eliminare il movimento?', message: 'Potrai annullare per alcuni secondi.', label: 'Elimina' })) removeMoves([m], onDone);
}

/** context-menu / action-sheet items for one movement */
export function moveActions(m: Move, o: { onSelect?: () => void } = {}): ActionItem[] {
  const out: ActionItem[] = [];
  if (!m.pending) out.push({ label: 'Modifica', icon: ic('Pencil'), onSelect: () => editMove(m) });
  out.push({ label: 'Duplica', icon: ic('Copy'), onSelect: () => duplicateMove(m) });
  if (!m.pending) {
    out.push({ label: 'Tag…', icon: ic('Hash'), onSelect: () => tagMoves([m]) });
    out.push({ label: 'Cambia categoria', icon: ic('Tag'), onSelect: () => changeCategory([m]) });
  }
  if (o.onSelect) out.push({ label: 'Seleziona', icon: ic('CheckCircle2'), onSelect: o.onSelect });
  out.push({ label: 'Copia importo', icon: ic('Banknote'), onSelect: () => copyAmount(m) });
  out.push({ label: 'Copia titolo', icon: ic('FileText'), onSelect: () => copyTitle(m) });
  out.push({ label: 'Elimina', icon: ic('Trash2'), destructive: true, onSelect: () => removeMoves([m]) });
  return out;
}

export const openMove = (m: Move) => {
  if (m.pending) { void actionSheet({ title: m.title, message: 'In attesa di sincronizzazione', actions: moveActions(m) }); return; }
  nav.push(`/moves/${m.id}`, { tx: m });
};

export { api };
