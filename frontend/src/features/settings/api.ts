import { apiClient } from '@/lib/api';

export interface Session { id: string | number; createdAt: string; expiresAt: string; current: boolean }
export interface Passkey { id: string | number; name: string; createdAt: string; deviceType?: string; backedUp?: boolean }
export interface BankAccountLink { id: number; iban?: string | null; currency?: string; accountName?: string | null }
export interface BankSession {
  id: number; aspsp_name: string; aspsp_country: string; valid_until: string | null; status: string;
  last_sync_at: string | null; last_sync_error: string | null; accounts: BankAccountLink[];
}
export interface BankStatus { redirectUrl: string; suggestedBanks: Array<{ name: string; country: string; label: string }>; sessions: BankSession[] }
export interface Aspsp { name: string; country: string; logo?: string }
export interface AiStatus {
  llmUrl: string; model: string; reachable: boolean; lookbackDays: number; counts: Record<string, number>;
  run: { running: boolean; total: number; done: number; failed: number; finishedAt: string | null; lastResult: unknown };
}

export const sx = {
  appInfo: () => apiClient.get<{ version: string; buildTime: string; commit: string | null }>('/app/info'),
  authStatus: () => apiClient.get<{ hasPasskey: boolean; hasPassword: boolean; email: string }>('/auth/status'),
  changePassword: (data: { currentPassword?: string; newPassword: string }) => apiClient.put('/auth/password', data),
  sessions: () => apiClient.get<{ sessions: Session[] }>('/auth/sessions'),
  revokeSession: (id: string | number) => apiClient.delete<{ success: boolean; current: boolean }>(`/auth/sessions/${id}`),
  passkeys: () => apiClient.get<{ passkeys: Passkey[] }>('/auth/passkeys'),
  deletePasskey: (id: string | number) => apiClient.delete(`/auth/passkeys/${id}`),
  exportData: (format: 'json' | 'csv') => apiClient.get<Blob>('/export', { params: { format }, responseType: 'blob', timeout: 60000 }),
};

export const errMsg = (e: unknown, fallback = 'Operazione non riuscita'): string => {
  const x = e as { response?: { data?: { error?: string } }; message?: string };
  return x?.response?.data?.error || x?.message || fallback;
};

export const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
export const fmtDateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'mai');
export const ago = (iso?: string | null) => {
  if (!iso) return 'mai';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'ora'; if (m < 60) return `${m} min fa`; if (m < 1440) return `${Math.round(m / 60)} h fa`;
  return `${Math.round(m / 1440)} g fa`;
};
