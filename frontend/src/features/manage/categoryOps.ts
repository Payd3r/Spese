import type { QueryClient } from '@tanstack/react-query';
import { confirmDestructive, toast, haptic } from '@/app';
import { api, isFullyOnline } from '@/lib/api';
import type { Category, Transaction } from '@/types/api';
import { refreshAll, errMsg } from './data';
import { pickOption } from './kit';

async function migrateUsages(fromId: number, toId: number) {
  // transactions: page through (moved rows drop out of the filter, so offset stays 0)
  for (let guard = 0; guard < 100; guard++) {
    const r = await api.transactions.getAll({ categoryId: fromId, includeLoans: true, limit: 100, offset: 0 });
    const txs: Transaction[] = r.data.transactions || [];
    if (!txs.length) break;
    for (let i = 0; i < txs.length; i += 6) {
      await Promise.all(txs.slice(i, i + 6).map((t) => api.transactions.update(t.id, { categoryId: toId })));
    }
  }
  // recurring expenses
  const rec = await api.analytics.recurring();
  const list: Array<{ id: number; categoryId: number | null }> = Array.isArray(rec.data) ? rec.data : [];
  for (const x of list.filter((x) => x.categoryId === fromId)) await api.analytics.saveRecurring({ ...x, categoryId: toId }, x.id);
}

/** Delete a category; if it is in use, ask where to move its movements first. */
export async function deleteCategory(cat: Category, all: Category[], qc: QueryClient): Promise<boolean> {
  if (cat.isSystem) { toast.error('Le categorie di sistema non si possono eliminare'); return false; }
  if (!isFullyOnline()) { toast.error('Serve la connessione per eliminare una categoria'); return false; }
  const used = cat.usageCount || 0;
  let target: number | null = null;
  if (used > 0) {
    const options = all.filter((c) => c.type === cat.type && c.id !== cat.id && !c.excludeFromTotals && c.name !== 'Trasferimento')
      .map((c) => ({ value: c.id, label: c.name, icon: c.icon, color: c.color }));
    const picked = await pickOption({ title: 'Sposta in…', message: `${used} moviment${used === 1 ? 'o usa' : 'i usano'} "${cat.name}". Scegli la categoria in cui spostarli prima di eliminarla.`, options });
    if (picked == null) return false;
    target = picked as number;
    const dest = all.find((c) => c.id === target)?.name;
    if (!(await confirmDestructive({ title: `Eliminare "${cat.name}"?`, message: `${used} moviment${used === 1 ? 'o verrà spostato' : 'i verranno spostati'} in "${dest}".`, label: 'Sposta ed elimina' }))) return false;
  } else if (!(await confirmDestructive({ title: `Eliminare "${cat.name}"?`, label: 'Elimina categoria' }))) return false;
  try {
    if (target) { toast('Sposto i movimenti…'); await migrateUsages(cat.id, target); }
    await api.categories.delete(cat.id);
    haptic('success'); toast.success('Categoria eliminata');
    await refreshAll(qc);
    return true;
  } catch (e) { haptic('error'); toast.error(errMsg(e, 'Impossibile eliminare la categoria')); await refreshAll(qc); return false; }
}
