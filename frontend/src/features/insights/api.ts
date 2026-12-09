import { api } from '@/lib/api';

export const analyticsApi = api.analytics;
export const categoriesApi = api.categories;
export const transactionsApi = (p: Parameters<typeof api.transactions.getAll>[0]) => api.transactions.getAll(p);
