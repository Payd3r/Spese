import type { QueryClient } from '@tanstack/react-query';
import { confirmDestructive, toast, haptic } from '@/app';
import { api, isFullyOnline } from '@/lib/api';
import type { Account } from '@/types/api';
import { refreshAll, errMsg } from './data';

export async function deleteAccount(a: Account, qc: QueryClient): Promise<boolean> {
  if (!isFullyOnline()) { toast.error('Serve la connessione per eliminare un conto'); return false; }
  if (!(await confirmDestructive({ title: `Eliminare "${a.name}"?`, message: 'Il conto deve essere privo di movimenti. L\'operazione non si può annullare.', label: 'Elimina conto' }))) return false;
  try {
    await api.accounts.delete(a.id);
    haptic('success'); toast.success('Conto eliminato');
    await refreshAll(qc);
    return true;
  } catch (e) { haptic('error'); toast.error(errMsg(e, 'Impossibile eliminare il conto')); return false; }
}

