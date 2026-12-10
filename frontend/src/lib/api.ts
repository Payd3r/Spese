import axios, { AxiosError } from 'axios';
import { getAuthToken, removeAuthToken } from './authStorage';
import { getIsOnline } from '../hooks/useOnlineStatus';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

let serverReachable = true;

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use(
  async (config) => {
    const token = getAuthToken();
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => {
    serverReachable = true;
    return response;
  },
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      removeAuthToken();
      // handled by AuthContext (shows the login screen in place, no reload)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('auth:unauthorized'));
    }
    
    if (isNetworkError(error)) {
      serverReachable = false;
    }
    
    return Promise.reject(error);
  }
);

export const api = {
  auth: {
    getStatus: () => apiClient.get('/auth/status'),
    getRegisterOptions: () => apiClient.get('/auth/passkey/register-options'),
    verifyRegister: (body: any) => apiClient.post('/auth/passkey/register-verify', body),
    getLoginOptions: () => apiClient.get('/auth/passkey/login-options'),
    verifyLogin: (body: any) => apiClient.post('/auth/passkey/login-verify', body),
    login: (username: string, password: string) => apiClient.post('/auth/login', { username, password }),
    setPassword: (newPassword: string, currentPassword?: string) =>
      apiClient.put('/auth/password', { newPassword, ...(currentPassword ? { currentPassword } : {}) }),
    logout: () => apiClient.post('/auth/logout'),
    me: () => apiClient.get('/auth/me'),
    updateProfile: (data: { name?: string; defaultCurrency?: string }) =>
      apiClient.put('/auth/profile', data),
  },
  
  accounts: {
    getAll: () => apiClient.get('/accounts'),
    getOne: (id: number) => apiClient.get(`/accounts/${id}`),
    create: (data: { name: string; icon?: string; currency: string }) => apiClient.post('/accounts', data),
    update: (id: number, data: { name?: string; icon?: string; currency?: string }) => apiClient.put(`/accounts/${id}`, data),
    delete: (id: number) => apiClient.delete(`/accounts/${id}`),
    reconcile: (id: number, balance: number) => apiClient.post(`/accounts/${id}/reconcile`, { balance }),
  },
  
  categories: {
    getAll: (type?: 'income' | 'expense') => apiClient.get('/categories', { params: { type } }),
    create: (data: { name: string; icon?: string; color?: string; type: 'income' | 'expense'; excludeFromTotals?: boolean }) => apiClient.post('/categories', data),
    update: (id: number, data: { name?: string; icon?: string; color?: string; excludeFromTotals?: boolean }) => apiClient.put(`/categories/${id}`, data),
    delete: (id: number) => apiClient.delete(`/categories/${id}`),
  },
  
  transactions: {
    getAll: (params?: {
      accountId?: number;
      categoryId?: number;
      type?: 'income' | 'expense';
      startDate?: string;
      endDate?: string;
      search?: string;
      note?: string;
      includeLoans?: boolean;
      limit?: number;
      offset?: number;
    }) => apiClient.get('/transactions', { params }),
    getOne: (id: number) => apiClient.get(`/transactions/${id}`),
    create: (data: {
      accountId: number;
      categoryId: number;
      amount: number;
      currency?: string;
      type: 'income' | 'expense';
      title: string;
      note?: string;
      transactionDate: string;
      clientRequestId?: string;
    }) => apiClient.post('/transactions', data),
    update: (id: number, data: Partial<{
      accountId: number;
      categoryId: number;
      amount: number;
      currency?: string;
      type: 'income' | 'expense';
      title: string;
      note?: string;
      transactionDate: string;
    }>) => apiClient.put(`/transactions/${id}`, data),
    delete: (id: number) => apiClient.delete(`/transactions/${id}`),
  },
  
  stats: {
    getDashboard: (period?: 'day' | 'week' | 'month' | 'year', type?: 'income' | 'expense') =>
      apiClient.get('/stats/dashboard', { params: { period, type } }),
    getCategoryStats: (type?: 'income' | 'expense') =>
      apiClient.get('/stats/categories', { params: { type } }),
  },
  
  currencies: {
    getAll: () => apiClient.get('/currencies'),
    convert: (amount: number, from: string, to: string) =>
      apiClient.get('/currencies/convert', { params: { amount, from, to } }),
  },
  
  loans: {
    getAll: (params?: { status?: 'active' | 'closed' }) => apiClient.get('/loans', { params }),
    getOne: (id: number) => apiClient.get(`/loans/${id}`),
    create: (data: {
      title: string;
      amount: number;
      currency: string;
      fromAccountId: number;
      categoryId: number;
      loanDate: string;
      note?: string;
      clientRequestId?: string;
    }) => apiClient.post('/loans', data),
    addRepayment: (id: number, data: {
      amount: number;
      currency: string;
      toAccountId: number;
      repaymentDate: string;
      description?: string;
      clientRequestId?: string;
    }) => apiClient.post(`/loans/${id}/repayments`, data),
    close: (id: number, data?: { clientRequestId?: string }) => apiClient.post(`/loans/${id}/close`, data),
    delete: (id: number) => apiClient.delete(`/loans/${id}`),
    adminValidate: (data: { username: string; password: string }) =>
      apiClient.post('/loans/admin/validate', data),
    adminConvertFromTransaction: (data: {
      username: string;
      password: string;
      transactionId: number;
      categoryId: number;
      title: string;
      note?: string;
    }) => apiClient.post('/loans/admin/convert-from-transaction', data),
    adminAttachRepaymentTransaction: (id: number, data: {
      username: string;
      password: string;
      transactionId: number;
      description?: string;
    }) => apiClient.post(`/loans/admin/${id}/attach-repayment-transaction`, data),
  },

  banking: {
    getStatus: () => apiClient.get('/banking/status'),
    listAspsps: (country?: string) => apiClient.get('/banking/aspsps', { params: { country } }),
    startAuth: (data: { aspspName: string; country: string }) =>
      apiClient.post('/banking/auth', data),
    exchange: (data: { code: string; state?: string }) =>
      apiClient.post('/banking/exchange', data),
    sync: (data?: {
      lookbackDays?: number;
      sendPush?: boolean;
      createNew?: boolean;
      linkExisting?: boolean;
    }) => apiClient.post('/banking/sync', data || {}),
    deleteSession: (id: number) => apiClient.delete(`/banking/sessions/${id}`),
  },

  wealth: {
    overview: (live = false) => apiClient.get('/wealth/overview', { params: live ? { live: 1 } : {} }),
    history: (days = 365) => apiClient.get('/wealth/history', { params: { days } }),
    liquidityHistory: (days = 30) => apiClient.get('/wealth/liquidity-history', { params: { days } }),
    sync: () => apiClient.post('/wealth/sync', {}, { timeout: 60000 }),
    refreshPrices: () => apiClient.post('/wealth/prices/refresh', {}, { timeout: 60000 }),
    updateHolding: (id: number, data: { quantity?: number; costBasis?: number; ticker?: string }) =>
      apiClient.put(`/wealth/holdings/${id}`, data),
    getSettings: () => apiClient.get('/wealth/settings'),
    updateSettings: (data: Record<string, string | number>) => apiClient.put('/wealth/settings', data),
  },

  ai: {
    status: () => apiClient.get('/ai/status'),
    run: () => apiClient.post('/ai/run'),
    reprocess: (from: string, to: string) => apiClient.post('/ai/reprocess', { from, to }),
    tags: () => apiClient.get('/ai/tags'),
    createTag: (name: string) => apiClient.post('/ai/tags', { name }),
    renameTag: (id: number, name: string) => apiClient.put(`/ai/tags/${id}`, { name }),
    deleteTag: (id: number) => apiClient.delete(`/ai/tags/${id}`),
    bulkTags: (transactionIds: number[], addTagIds: number[], removeTagIds: number[]) =>
      apiClient.post('/ai/transactions/tags/bulk', { transactionIds, addTagIds, removeTagIds }),
    reviewCount: () => apiClient.get('/ai/review/count'),
    review: () => apiClient.get('/ai/review'),
    confirm: (ids: number[]) => apiClient.post('/ai/review/confirm', { ids }),
    correct: (id: number, data: { categoryId?: number; title?: string; tagIds?: number[] }) =>
      apiClient.put(`/ai/review/${id}`, data),
  },

  analytics: {
    summary: (start: string, end: string, monthlyFrom?: string, categoryId?: number) => apiClient.get('/analytics/summary', { params: { start, end, monthlyFrom, categoryId } }),
    savingsRate: () => apiClient.get('/analytics/savings-rate'),
    fees: (year?: number) => apiClient.get('/analytics/fees', { params: year ? { year } : undefined }),
    monthForecast: () => apiClient.get('/analytics/month-forecast'),
    spendingPace: () => apiClient.get('/analytics/spending-pace'),
    recurring: () => apiClient.get('/analytics/recurring'),
    saveRecurring: (data: any, id?: number) =>
      id ? apiClient.put(`/analytics/recurring/${id}`, data) : apiClient.post('/analytics/recurring', data),
    deleteRecurring: (id: number) => apiClient.delete(`/analytics/recurring/${id}`),
  },

  push: {
    getVapidPublicKey: () => apiClient.get('/push/vapid-public-key'),
    getStatus: () => apiClient.get('/push/status'),
    subscribe: (subscription: PushSubscriptionJSON) =>
      apiClient.post('/push/subscribe', { subscription }),
    unsubscribe: (endpoint: string) =>
      apiClient.delete('/push/subscribe', { data: { endpoint } }),
  },
};

export function isOnline(): boolean {
  return getIsOnline();
}

export function isServerReachable(): boolean {
  return serverReachable;
}

export function isFullyOnline(): boolean {
  return isOnline() && isServerReachable();
}

export async function checkServerHealth(): Promise<boolean> {
  if (!isOnline()) {
    serverReachable = false;
    return false;
  }

  try {
    await axios.get('/health', {
      timeout: 2000,
      validateStatus: (status) => status === 200,
    });
    serverReachable = true;
    return true;
  } catch (error: any) {
    if (isNetworkError(error)) {
      serverReachable = false;
    } else {
      serverReachable = true;
    }
    return serverReachable;
  }
}

function isNetworkError(error: AxiosError): boolean {
  if (!error.response) {
    return true;
  }
  
  const networkErrorCodes = [
    'ECONNREFUSED',
    'ETIMEDOUT', 
    'ENETUNREACH',
    'ERR_NETWORK',
    'ERR_INTERNET_DISCONNECTED'
  ];
  
  return networkErrorCodes.includes(error.code || '') || 
         error.message.includes('Network Error') ||
         error.message.includes('timeout');
}
