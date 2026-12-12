export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url: string;
  role: string;
}

export type JenisDinas = 'biasa' | 'fullboard' | 'dalam_kota';
export type ComponentType = 'uang_harian' | 'uang_rapat' | 'taksi_riil' | 'hotel' | 'transport_berangkat' | 'transport_pulang' | 'lainnya';
export type PayoutTarget = 'rekening_saya' | 'koperasi';
export type ComponentSource = 'auto_history' | 'auto_sbm' | 'monita' | 'manual';

export interface TripComponent {
  id?: string;
  trip_id?: string;
  component_type: ComponentType;
  label: string;
  qty: number;
  unit_amount: number;
  total_amount: number;
  payout_target: PayoutTarget;
  source: ComponentSource;
  sort_order?: number;
}

export interface Trip {
  id: string;
  nama: string;
  tujuan: string;
  lokasi_acara?: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  status: string;
  jenis_dinas?: JenisDinas;
  nomor_st?: string;
  nomor_spd?: string;
  nomor_spb?: string;
  kode_akun?: string;
  uang_dinas: number | null;
  nominal_monita: number | null;
  total_spb?: number;
  estimasi_transport?: number | null;
  dokumen_url?: string | null;
  dokumen_nama?: string | null;
  tanggal_dibayar: string | null;
  catatan: string;
  link_monita: string;
  settlement_note: string;
  total_pengeluaran: number;
  pengeluaran_pribadi?: number;
  talangan_koperasi?: number;
  talangan_count?: number;
  saldo: number;
  uang_bersih: number | null;
  is_owner?: boolean;
  owner_name?: string;
  collaborators_count?: number;
  components?: TripComponent[];
  created_at: string;
  updated_at: string;
}

export interface Expense {
  id: string;
  trip_id: string;
  user_id?: string;
  user_name?: string;
  user_avatar?: string;
  can_edit?: boolean;
  category_id: string;
  category_nama: string;
  payment_method_id: string;
  payment_method_nama: string;
  payment_method_billing_type?: 'personal' | 'talangan' | 'koperasi';
  deskripsi: string;
  jumlah: number;
  tanggal: string;
  created_at: string;
}

export interface SBMRate {
  id: string;
  provinsi: string;
  ibukota: string;
  kota?: string[];
  uang_harian: number;
  uang_harian_fullboard: number;
  uang_harian_dalam_kota: number;
  uang_transport: number;
  created_at: string;
  updated_at: string;
}

export interface Workspace {
  id: string;
  nama: string;
  owner_id: string;
  join_code?: string;
  role?: string;
  member_count?: number;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceMember {
  id: string;
  workspace_id: string;
  user_id: string;
  name: string;
  email: string;
  avatar_url: string;
  role: string;
  created_at: string;
}

export interface CurrentWorkspaceData {
  workspace: Workspace;
  members: WorkspaceMember[];
  join_code?: string;
}

export interface UserSearchItem {
  id: string;
  email: string;
  name: string;
  avatar_url: string;
  role: string;
}

export interface Category {
  id: string;
  nama: string;
}

export type BillingType = 'personal' | 'talangan' | 'koperasi';

export interface PaymentMethod {
  id: string;
  nama: string;
  billing_type?: BillingType;
}

export interface Dashboard {
  belum_lunas: number;
  pemasukan_bulan_ini?: number;
  pemasukan_bulan_lalu: number;
  estimasi_belum_cair: number;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  avatar_url: string;
  role: string;
  created_at: string;
  trip_count: number;
}

export interface AdminStats {
  total_users: number;
  total_trips: number;
  total_expenses_rp: number;
  total_uang_dinas_rp: number;
}

export interface CategorySpending {
  category_id: string;
  category_nama: string;
  total: number;
  percentage: number;
}

export interface PaymentMethodSpending {
  payment_method_id: string;
  payment_method_nama: string;
  total: number;
  percentage: number;
}

export interface DestinationStat {
  tujuan: string;
  trip_count: number;
  percentage: number;
}

export interface MonthlyCashflowStat {
  month: string;
  income: number;
  expense: number;
  trip_count: number;
}

export interface AnalyticsData {
  total_expenses_rp: number;
  personal_expenses_rp?: number;
  total_uang_dinas_rp: number;
  total_uang_bersih_rp?: number;
  paid_trips_count?: number;
  average_uang_bersih_trip?: number;
  average_expense_trip: number;
  total_days: number;
  total_trips?: number;
  daily_burn_rate: number;
  personal_share_pct: number;
  budget_realization_pct: number;
  categories: CategorySpending[];
  payment_methods: PaymentMethodSpending[];
  destinations?: DestinationStat[];
  monthly_cashflow?: MonthlyCashflowStat[];
  available_years?: number[];
}

const inflightGets = new Map<string, Promise<any>>();
const masterCache = new Map<string, { data: any; expiresAt: number }>();
const MASTER_CACHE_TTL_MS = 5 * 60 * 1000;
const dataCache = new Map<string, { data: any; expiresAt: number }>();
const DATA_CACHE_TTL_MS = 30 * 1000;

function shouldCacheGetPath(path: string): boolean {
  if (path.startsWith('/api/trips/estimate')) return false;
  return (
    path === '/api/dashboard' ||
    path === '/api/trips' ||
    path.startsWith('/api/trips/') ||
    path.startsWith('/api/analytics')
  );
}

export function invalidateDataCache(prefix?: string) {
  if (!prefix) {
    dataCache.clear();
    return;
  }
  for (const key of dataCache.keys()) {
    if (key.includes(prefix)) dataCache.delete(key);
  }
}

function invalidateForMutation(path: string) {
  if (path.startsWith('/api/workspaces')) {
    dataCache.clear();
    return;
  }
  if (path.startsWith('/api/trips') || path.startsWith('/api/expenses')) {
    invalidateDataCache('/api/trips');
    invalidateDataCache('/api/dashboard');
    invalidateDataCache('/api/analytics');
    return;
  }
  dataCache.clear();
}

function cachedMasterFetch<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const cached = masterCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.data as T);
  }
  const existing = inflightGets.get(key);
  if (existing) return existing as Promise<T>;

  const req = fetcher()
    .then((data) => {
      masterCache.set(key, { data, expiresAt: Date.now() + MASTER_CACHE_TTL_MS });
      return data;
    })
    .finally(() => {
      inflightGets.delete(key);
    });
  inflightGets.set(key, req);
  return req;
}

export function invalidateMasterCache(prefix?: string) {
  if (!prefix) {
    masterCache.clear();
    return;
  }
  for (const key of masterCache.keys()) {
    if (key.startsWith(prefix)) masterCache.delete(key);
  }
}

async function apiFetch<T>(path: string, opts?: RequestInit): Promise<T> {
  const activeWsId = typeof localStorage !== 'undefined' ? localStorage.getItem('active_workspace_id') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts?.headers as Record<string, string> || {}),
  };
  if (activeWsId && !headers['X-Workspace-ID']) {
    headers['X-Workspace-ID'] = activeWsId;
  }

  const method = (opts?.method || 'GET').toUpperCase();
  const dedupKey = method === 'GET' ? `${activeWsId || ''}:${path}` : '';
  const canCache = method === 'GET' && shouldCacheGetPath(path);
  if (canCache) {
    const cached = dataCache.get(dedupKey);
    if (cached && cached.expiresAt > Date.now()) {
      return Promise.resolve(cached.data as T);
    }
  }
  if (dedupKey) {
    const existing = inflightGets.get(dedupKey);
    if (existing) return existing as Promise<T>;
  }

  const run = async (): Promise<T> => {
    const res = await fetch(path, {
      ...opts,
      credentials: 'same-origin',
      headers,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `HTTP ${res.status}`);
    }
    if (method !== 'GET') {
      invalidateForMutation(path);
    }
    if (res.status === 204) return undefined as T;
    const json = await res.json();
    const result = json.data !== undefined ? json.data : json;
    if (canCache) {
      dataCache.set(dedupKey, { data: result, expiresAt: Date.now() + DATA_CACHE_TTL_MS });
    }
    return result;
  };

  if (!dedupKey) return run();

  const p = run().finally(() => inflightGets.delete(dedupKey));
  inflightGets.set(dedupKey, p);
  return p;
}

export interface ParseDocumentResult {
  doc_type: string;
  nomor_surat: string;
  nama: string;
  tujuan: string;
  lokasi_raw: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  jenis_dinas?: JenisDinas;
  catatan: string;
  dokumen_url?: string;
  dokumen_nama?: string;
}

export interface TripEstimate {
  components: TripComponent[];
  estimasi_masuk_rekening: number;
  total_spb: number;
  source_summary: string;
  history_count: number;
  matched_sbm?: SBMRate;
}

export interface MonitaParseResult {
  nama: string;
  tujuan: string;
  lokasi_acara: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  jenis_dinas: JenisDinas;
  nomor_st: string;
  nomor_spd: string;
  nomor_spb: string;
  kode_akun: string;
  components: TripComponent[];
  total_spb: number;
  estimasi_masuk_rekening: number;
}

// Auth
export const getMe = () => apiFetch<User>('/auth/me');
export const logout = () => fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' });

// Dashboard & Analytics
export const getDashboard = () => apiFetch<Dashboard>('/api/dashboard');
export const getAnalytics = (year?: number) => {
  const query = typeof year === 'number' && year > 0 ? `?year=${year}` : '';
  return apiFetch<AnalyticsData>(`/api/analytics${query}`);
};

// Trips
export const getTrips = () => apiFetch<Trip[]>('/api/trips');
export const getTrip = (id: string) => apiFetch<Trip>(`/api/trips/${id}`);
export const createTrip = (data: Partial<Trip>) => apiFetch<Trip>('/api/trips', { method: 'POST', body: JSON.stringify(data) });
export const updateTrip = (id: string, data: Partial<Trip>) => apiFetch<Trip>(`/api/trips/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteTrip = (id: string) => apiFetch<void>(`/api/trips/${id}`, { method: 'DELETE' });
export const estimateTripBudget = (tujuan: string, days: number, jenisDinas: JenisDinas) => {
  const params = new URLSearchParams({ tujuan, days: String(days), jenis_dinas: jenisDinas });
  return apiFetch<TripEstimate>(`/api/trips/estimate?${params.toString()}`);
};
export const parseMonitaText = (text: string) =>
  apiFetch<MonitaParseResult>('/api/trips/parse-monita', { method: 'POST', body: JSON.stringify({ text }) });
export const getTripComponents = (id: string) => apiFetch<TripComponent[]>(`/api/trips/${id}/components`);
export const updateTripComponents = (
  id: string,
  payload: {
    components: TripComponent[];
    jenis_dinas?: JenisDinas;
    nomor_st?: string;
    nomor_spd?: string;
    nomor_spb?: string;
    kode_akun?: string;
  }
) =>
  apiFetch<{ components: TripComponent[]; estimasi_masuk_rekening: number; total_spb: number }>(
    `/api/trips/${id}/components`,
    { method: 'PUT', body: JSON.stringify(payload) }
  );
export const parseDocument = async (file: File): Promise<ParseDocumentResult> => {
  const formData = new FormData();
  formData.append('file', file);
  const activeWsId = typeof localStorage !== 'undefined' ? localStorage.getItem('active_workspace_id') : null;
  const headers: Record<string, string> = {};
  if (activeWsId) {
    headers['X-Workspace-ID'] = activeWsId;
  }
  const res = await fetch('/api/trips/parse-document', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  const json = await res.json();
  return json.data !== undefined ? json.data : json;
};

// Expenses
export const getExpenses = (tripId: string) => apiFetch<Expense[]>(`/api/trips/${tripId}/expenses`);
export const createExpense = (tripId: string, data: Partial<Expense>) => apiFetch<Expense>(`/api/trips/${tripId}/expenses`, { method: 'POST', body: JSON.stringify(data) });
export const updateExpense = (id: string, data: Partial<Expense>) => apiFetch<Expense>(`/api/expenses/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteExpense = (id: string) => apiFetch<void>(`/api/expenses/${id}`, { method: 'DELETE' });

// Master data
export const getCategories = () => cachedMasterFetch('categories', () => apiFetch<Category[]>('/api/categories'));
export const getPaymentMethods = () => cachedMasterFetch('payment_methods', () => apiFetch<PaymentMethod[]>('/api/payment-methods'));
export const getSBMRates = (q?: string) => {
  const trimmed = typeof q === 'string' ? q.trim() : '';
  if (!trimmed) {
    return cachedMasterFetch('sbm_rates', () => apiFetch<SBMRate[]>('/api/sbm'));
  }
  return apiFetch<SBMRate[]>(`/api/sbm?q=${encodeURIComponent(trimmed)}`);
};
export const createSBMRate = async (data: Partial<SBMRate>) => {
  const res = await apiFetch<SBMRate>('/api/admin/sbm', { method: 'POST', body: JSON.stringify(data) });
  invalidateMasterCache('sbm_rates');
  return res;
};
export const updateSBMRate = async (id: string, data: Partial<SBMRate>) => {
  const res = await apiFetch<SBMRate>(`/api/admin/sbm/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  invalidateMasterCache('sbm_rates');
  return res;
};
export const deleteSBMRate = async (id: string) => {
  await apiFetch<void>(`/api/admin/sbm/${id}`, { method: 'DELETE' });
  invalidateMasterCache('sbm_rates');
};

// Users search
export const searchUsers = (q?: string) => {
  const query = typeof q === 'string' && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiFetch<UserSearchItem[]>(`/api/users${query}`);
};

// Workspaces
export const getWorkspaces = () => apiFetch<Workspace[]>('/api/workspaces');
export const createWorkspace = (data: { nama: string }) => apiFetch<Workspace>('/api/workspaces', { method: 'POST', body: JSON.stringify(data) });
export const getCurrentWorkspace = () => apiFetch<CurrentWorkspaceData>('/api/workspaces/current');
export const joinWorkspace = (code: string) => apiFetch<Workspace>('/api/workspaces/join', { method: 'POST', body: JSON.stringify({ code }) });
export const regenerateJoinCode = () => apiFetch<{ join_code: string }>('/api/workspaces/regenerate-code', { method: 'POST' });
export const removeWorkspaceMember = (workspaceId: string, userId: string) => apiFetch<void>(`/api/workspaces/${workspaceId}/members/${userId}`, { method: 'DELETE' });

// Admin
export const getAdminUsers = () => apiFetch<AdminUser[]>('/api/admin/users');
export const updateUserRole = (id: string, role: string) => apiFetch<{ id: string; role: string }>(`/api/admin/users/${id}/role`, {
  method: 'PUT',
  body: JSON.stringify({ role }),
});
export const getAdminStats = () => apiFetch<AdminStats>('/api/admin/stats');
export const createAdminUser = (data: { email: string; name: string; role: 'admin' | 'user' }) =>
  apiFetch<AdminUser>('/api/admin/users', { method: 'POST', body: JSON.stringify(data) });
export const createCategory = async (nama: string) => {
  const res = await apiFetch<Category>('/api/admin/categories', { method: 'POST', body: JSON.stringify({ nama }) });
  invalidateMasterCache('categories');
  return res;
};
export const updateCategory = async (id: string, nama: string) => {
  const res = await apiFetch<Category>(`/api/admin/categories/${id}`, { method: 'PUT', body: JSON.stringify({ nama }) });
  invalidateMasterCache('categories');
  return res;
};
export const deleteCategoryApi = async (id: string) => {
  await apiFetch<void>(`/api/admin/categories/${id}`, { method: 'DELETE' });
  invalidateMasterCache('categories');
};
export const createPaymentMethod = async (nama: string, billing_type?: BillingType) => {
  const res = await apiFetch<PaymentMethod>('/api/admin/payment-methods', {
    method: 'POST',
    body: JSON.stringify(billing_type ? { nama, billing_type } : { nama }),
  });
  invalidateMasterCache('payment_methods');
  return res;
};
export const updatePaymentMethod = async (id: string, nama: string, billing_type?: BillingType) => {
  const res = await apiFetch<PaymentMethod>(`/api/admin/payment-methods/${id}`, {
    method: 'PUT',
    body: JSON.stringify(billing_type ? { nama, billing_type } : { nama }),
  });
  invalidateMasterCache('payment_methods');
  return res;
};
export const deletePaymentMethodApi = async (id: string) => {
  await apiFetch<void>(`/api/admin/payment-methods/${id}`, { method: 'DELETE' });
  invalidateMasterCache('payment_methods');
};
