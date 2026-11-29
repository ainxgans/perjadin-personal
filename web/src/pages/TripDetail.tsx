import { Component, createSignal, createResource, onMount, onCleanup, Show, For } from 'solid-js';
import { useParams, useNavigate, A } from '@solidjs/router';
import {
  getTrip,
  getExpenses,
  updateTrip,
  deleteTrip,
  deleteExpense,
  type Expense,
} from '../api';
import StatusBadge from '../components/StatusBadge';
import ExpenseForm from '../components/ExpenseForm';
import ConfirmModal from '../components/ConfirmModal';
import { toast } from '../store/toast';
import {
  ArrowLeftIcon,
  EditIcon,
  TrashIcon,
  PlusIcon,
  ReceiptIcon,
  CalendarIcon,
  MapPinIcon,
  UsersIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileTextIcon,
} from '../components/Icons';
import { formatDateIndo, formatTripDateIndo } from '../utils/date';
import { formatRp } from '../store/privacy';

const getPaymentBadgeClass = (method: string) => {
  const m = (method || '').toLowerCase();
  if (m.includes('pribadi')) return 'badge badge-gray';
  if (m.includes('koperasi')) return 'badge badge-green';
  if (m.includes('talangan')) return 'badge badge-orange';
  return 'badge badge-gray';
};

const TripDetail: Component = () => {
  const params = useParams();
  const navigate = useNavigate();
  const [trip, { refetch: refetchTrip }] = createResource(() => params.id, getTrip);
  const [expenses, { refetch: refetchExpenses }] = createResource(() => params.id, getExpenses);

  onMount(() => {
    const onRefresh = () => {
      refetchTrip();
      refetchExpenses();
    };
    window.addEventListener('perjadin:refresh', onRefresh);
    onCleanup(() => window.removeEventListener('perjadin:refresh', onRefresh));
  });

  const [showForm, setShowForm] = createSignal(false);
  const [editingExpense, setEditingExpense] = createSignal<Expense | null>(null);
  const [copiedLink, setCopiedLink] = createSignal(false);
  const [copiedDest, setCopiedDest] = createSignal(false);
  const [updatingStatus, setUpdatingStatus] = createSignal(false);
  const [confirmState, setConfirmState] = createSignal<{
    type: 'trip' | 'expense';
    id: string;
    title: string;
    message: string;
  } | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const handleStatusChange = async (newStatus: string) => {
    const t = trip();
    if (!t || updatingStatus() || newStatus === t.status) return;
    setUpdatingStatus(true);
    try {
      const payload: any = { status: newStatus };
      if (newStatus === 'lunas' && !t.tanggal_dibayar) {
        payload.tanggal_dibayar = new Date().toISOString().slice(0, 10);
      }
      await updateTrip(t.id, payload);
      refetchTrip();
      toast.success('Status perjalanan diperbarui');
    } catch (err: any) {
      toast.error(err?.message || 'Gagal memperbarui status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleCopyDestination = async (dest: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(dest);
      } else {
        const ta = document.createElement('textarea');
        ta.value = dest;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedDest(true);
      setTimeout(() => setCopiedDest(false), 3000);
    } catch {
      // ignore clipboard errors
    }
  };
  const [expenseFilter, setExpenseFilter] = createSignal<'all' | 'talangan'>(
    typeof window !== 'undefined' && window.location.search.includes('filter=talangan') ? 'talangan' : 'all'
  );

  const handleCopyLink = async (rawUrl: string) => {
    try {
      const url = normalizeUrl(rawUrl);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // fallback
    }
  };

  const normalizeUrl = (url: string) => {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    return `https://${url}`;
  };

  const getInitialExpenseDate = () => {
    const today = new Date().toISOString().slice(0, 10);
    const tripData = trip();
    if (!tripData) return today;
    const start = tripData.tanggal_mulai;
    const end = tripData.tanggal_selesai || start;
    if (today >= start && today <= end) return today;
    return start;
  };

  const handleDeleteTrip = () => {
    if (!params.id) return;
    setConfirmState({
      type: 'trip',
      id: params.id,
      title: 'Hapus Perjalanan',
      message: 'Perjalanan dinas beserta seluruh rincian pengeluarannya akan dihapus permanen. Lanjutkan?',
    });
  };

  const handleDeleteExpense = (exp: Expense) => {
    setConfirmState({
      type: 'expense',
      id: exp.id,
      title: 'Hapus Pengeluaran',
      message: `Hapus pengeluaran "${exp.deskripsi || exp.category_nama}"?`,
    });
  };

  const handleConfirmDelete = async () => {
    const target = confirmState();
    if (!target || deleting()) return;
    setDeleting(true);
    try {
      if (target.type === 'trip') {
        await deleteTrip(target.id);
        toast.success('Perjalanan dihapus');
        setConfirmState(null);
        navigate('/');
      } else {
        await deleteExpense(target.id);
        toast.success('Pengeluaran dihapus');
        setConfirmState(null);
        refetchExpenses();
        refetchTrip();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Gagal menghapus data');
    } finally {
      setDeleting(false);
    }
  };

  const handleExpenseSaved = () => {
    const wasEdit = !!editingExpense();
    setShowForm(false);
    setEditingExpense(null);
    refetchExpenses();
    refetchTrip();
    toast.success(wasEdit ? 'Pengeluaran diperbarui' : 'Pengeluaran ditambahkan');
  };

  const openEdit = (exp: Expense) => {
    setEditingExpense(exp);
    setShowForm(true);
  };

  const filteredExpenses = () => {
    const exps = expenses() || [];
    if (expenseFilter() === 'talangan') {
      return exps.filter((e) => (e.payment_method_nama || '').toLowerCase().includes('talangan'));
    }
    return exps;
  };

  const talanganCount = () =>
    (expenses() || []).filter((e) => (e.payment_method_nama || '').toLowerCase().includes('talangan')).length;

  const groupedExpenses = () => {
    const exps = filteredExpenses();
    const groups: Record<string, Expense[]> = {};
    for (const e of exps) {
      (groups[e.category_nama] ??= []).push(e);
    }
    return groups;
  };

  const paymentMethodBreakdown = () => {
    const exps = expenses() || [];
    const map: Record<string, number> = {};
    for (const e of exps) {
      const name = e.payment_method_nama || 'Lainnya';
      map[name] = (map[name] || 0) + e.jumlah;
    }
    return Object.entries(map);
  };

  const getCategoryTotal = (exps: Expense[]) =>
    exps.reduce((sum, e) => sum + e.jumlah, 0);

  return (
    <div class="page" style="padding-bottom: 7rem;">
      <div style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1.25rem;">
        <A href="/" class="btn-icon-subtle" aria-label="Kembali ke Dashboard">
          <ArrowLeftIcon size={16} />
        </A>
        <span style="font-size: 0.8125rem; font-weight: 600; color: var(--text-secondary);">
          Detail Perjalanan
        </span>
      </div>

      <Show
        when={trip()}
        fallback={
          <div class="detail-hero-doppel" style="pointer-events: none;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; margin-bottom: 1rem;">
              <div style="flex: 1;">
                <div class="skeleton" style="height: 22px; width: 60%; margin-bottom: 0.5rem;" />
                <div class="skeleton" style="height: 14px; width: 45%;" />
              </div>
              <div class="skeleton" style="height: 24px; width: 92px; border-radius: 9999px;" />
            </div>
            <div class="detail-hero-stats">
              <div class="skeleton" style="height: 44px; width: 100%;" />
              <div class="skeleton" style="height: 44px; width: 100%;" />
              <div class="skeleton" style="height: 44px; width: 100%;" />
            </div>
          </div>
        }
      >
        {(t) => (
          <>
            {/* Hero Header */}
            <div class="detail-hero-doppel">
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem;">
                <div>
                  <div class="detail-hero-title">{t().nama}</div>
                  <div class="detail-hero-subtitle" style="display: flex; align-items: center; gap: 0.375rem; flex-wrap: wrap;">
                    <span style="display: inline-flex; align-items: center; gap: 0.25rem;">
                      <MapPinIcon size={13} style="color: var(--text-muted);" />
                      <span>{t().tujuan}</span>
                    </span>
                    <span style="margin: 0 0.125rem;">·</span>
                    <span style="display: inline-flex; align-items: center; gap: 0.25rem;">
                      <CalendarIcon size={13} style="color: var(--text-muted);" />
                      <span>{formatTripDateIndo(t().tanggal_mulai, t().tanggal_selesai)}</span>
                    </span>
                  </div>
                </div>
                <StatusBadge status={t().status} />
              </div>

              <div class="detail-hero-stats">
                <div>
                  <div class="detail-hero-stat-label">
                    {t().uang_dinas != null ? 'Uang Dinas (Bersih)' : 'Estimasi Monita'}
                  </div>
                  <div class="detail-hero-stat-val amount">
                    {t().uang_dinas != null
                      ? formatRp(t().uang_dinas!)
                      : t().nominal_monita != null
                      ? formatRp(t().nominal_monita!)
                      : '-'}
                  </div>
                </div>
                <div>
                  <div class="detail-hero-stat-label">Pengeluaran Sendiri</div>
                  <div class="detail-hero-stat-val amount">{formatRp(t().pengeluaran_pribadi ?? t().total_pengeluaran)}</div>
                </div>
                <div>
                  <div class="detail-hero-stat-label">Realisasi Dinas</div>
                  <div class="detail-hero-stat-val amount text-sky">
                    {t().uang_dinas && t().uang_dinas! > 0
                      ? `${Math.round(((t().pengeluaran_pribadi ?? t().total_pengeluaran) * 100) / t().uang_dinas!)}%`
                      : '-'}
                  </div>
                </div>
              </div>

              <Show when={(t().talangan_koperasi ?? 0) > 0}>
                <div style="font-size: 0.8125rem; color: var(--text-secondary); margin-bottom: 0.75rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.25rem; background: var(--bg-canvas); padding: 0.5rem 0.75rem; border-radius: 8px; border: 1px solid var(--border-subtle);">
                  <span>Ditalangi Koperasi (sudah dipotong dari uang masuk)</span>
                  <strong class="amount">{formatRp(t().talangan_koperasi!)}</strong>
                </div>
              </Show>

              <Show when={t().nominal_monita && t().uang_dinas != null && t().nominal_monita !== t().uang_dinas}>
                <div style="font-size: 0.8125rem; color: var(--text-muted); margin-bottom: 0.75rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.25rem;">
                  <span>Pagu Kotor Monita: <strong class="amount">{formatRp(t().nominal_monita!)}</strong></span>
                  <span>Potongan: <strong class="amount text-rose">{formatRp(t().nominal_monita! - t().uang_dinas!)}</strong></span>
                </div>
              </Show>

              <Show when={t().estimasi_transport != null && t().estimasi_transport! > 0}>
                <div style="font-size: 0.8125rem; color: var(--text-secondary); margin-bottom: 0.75rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.25rem; background: var(--bg-canvas); padding: 0.5rem 0.75rem; border-radius: 8px; border: 1px solid var(--border-subtle);">
                  <span>Estimasi Transport: <strong class="amount text-sky">{formatRp(t().estimasi_transport!)}</strong></span>
                  <Show when={t().nominal_monita != null && t().nominal_monita! >= t().estimasi_transport!}>
                    <span>Porsi Uang Harian: <strong class="amount text-emerald">{formatRp(t().nominal_monita! - t().estimasi_transport!)}</strong></span>
                  </Show>
                </div>
              </Show>

              <Show when={t().lokasi_acara}>
                <div style="font-size: 0.8125rem; color: var(--text-secondary); margin-bottom: 0.75rem; display: flex; align-items: flex-start; gap: 0.375rem; background: var(--bg-canvas); padding: 0.5rem 0.75rem; border-radius: 8px; border: 1px solid var(--border-subtle); line-height: 1.4;">
                  <MapPinIcon size={14} style="color: var(--accent); flex-shrink: 0; margin-top: 2px;" />
                  <span>{t().lokasi_acara}</span>
                </div>
              </Show>

              <Show when={t().lokasi_acara || t().tujuan}>
                {(() => {
                  const addr = () => t().lokasi_acara?.trim() || t().tujuan;
                  return (
                    <div style="margin-bottom: 0.75rem; display: flex; gap: 0.5rem; align-items: stretch;">
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn btn-sm btn-outline"
                        style="flex: 1; font-size: 0.75rem; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem;"
                      >
                        <MapPinIcon size={14} />
                        <span>Buka di Maps</span>
                      </a>
                      <button
                        type="button"
                        class="btn btn-sm btn-secondary"
                        style="font-size: 0.75rem; display: inline-flex; align-items: center; gap: 0.375rem; padding: 0.375rem 0.875rem;"
                        onClick={() => handleCopyDestination(addr())}
                        title="Salin alamat lokasi"
                      >
                        <Show when={copiedDest()} fallback={<><CopyIcon size={14} /><span>Salin Alamat</span></>}>
                          <CheckIcon size={14} style="color: var(--emerald);" />
                          <span class="text-emerald">Tersalin!</span>
                        </Show>
                      </button>
                    </div>
                  );
                })()}
              </Show>

              <Show when={t().dokumen_url}>
                <div style="margin-bottom: 0.75rem;">
                  <a
                    href={`/api/trips/${t().id}/dokumen`}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn btn-sm btn-outline"
                    style="width: 100%; font-size: 0.75rem; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem; border-color: rgba(56, 189, 248, 0.4); color: var(--sky);"
                  >
                    <FileTextIcon size={14} />
                    <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                      {t().dokumen_nama || 'Dokumen Surat Tugas / Undangan (PDF)'}
                    </span>
                  </a>
                </div>
              </Show>

              <Show when={t().link_monita}>
                <div style="margin-bottom: 0.75rem;">
                  <div style="display: flex; gap: 0.5rem; align-items: stretch;">
                    <a
                      href={normalizeUrl(t().link_monita)}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="btn btn-sm btn-outline"
                      style="flex: 1; font-size: 0.75rem; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem;"
                    >
                      <ExternalLinkIcon size={14} />
                      <span>Buka Transaksi Monita</span>
                    </a>
                    <button
                      type="button"
                      class="btn btn-sm btn-secondary"
                      style="font-size: 0.75rem; display: inline-flex; align-items: center; gap: 0.375rem; padding: 0.375rem 0.875rem;"
                      onClick={() => handleCopyLink(t().link_monita)}
                      title="Salin tautan Monita"
                    >
                      <Show when={copiedLink()} fallback={<><CopyIcon size={14} /><span>Salin</span></>}>
                        <CheckIcon size={14} style="color: var(--emerald);" />
                        <span class="text-emerald">Tersalin!</span>
                      </Show>
                    </button>
                  </div>
                </div>
              </Show>

              <Show when={t().catatan}>
                <div style="background: var(--bg-canvas); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 0.75rem; margin-bottom: 0.75rem; font-size: 0.8125rem; white-space: pre-wrap; color: var(--text-secondary); line-height: 1.45;">
                  <div style="font-size: 0.8125rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.25rem;">
                    Catatan perjalanan
                  </div>
                  {t().catatan}
                </div>
              </Show>

              <Show when={t().settlement_note}>
                <div style="background: var(--bg-canvas); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 0.75rem; margin-bottom: 0.75rem; font-size: 0.8125rem; white-space: pre-wrap; color: var(--text-secondary); line-height: 1.45;">
                  <div style="font-size: 0.8125rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.25rem;">
                    Catatan pencairan / klaim
                  </div>
                  {t().settlement_note}
                </div>
              </Show>

              <Show when={t().is_owner}>
                <div class="detail-hero-actions" style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                  <select
                    class="form-control"
                    aria-label="Ubah status perjalanan"
                    value={t().status}
                    disabled={updatingStatus()}
                    onChange={(e) => handleStatusChange(e.currentTarget.value)}
                    style="width: auto; min-width: 150px; height: 32px; padding: 0 0.625rem; font-size: 0.75rem; font-weight: 600;"
                  >
                    <option value="berlangsung">Berlangsung</option>
                    <option value="selesai">Proses · Urus Berkas</option>
                    <option value="diajukan">Proses · Pembayaran</option>
                    <option value="lunas">Selesai</option>
                  </select>
                  <Show when={t().status === 'selesai'}>
                    <button
                      type="button"
                      class="btn btn-sm btn-outline"
                      style="color: var(--amber); border-color: var(--amber-border); background: var(--amber-bg);"
                      disabled={updatingStatus()}
                      onClick={() => handleStatusChange('diajukan')}
                    >
                      <CheckIcon size={13} /> Sudah TTD
                    </button>
                  </Show>
                  <A href={'/trips/' + params.id + '/edit'} class="btn btn-sm btn-secondary">
                    <EditIcon size={14} /> Edit
                  </A>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline"
                    style="color: var(--rose);"
                    onClick={handleDeleteTrip}
                  >
                    <TrashIcon size={14} /> Hapus
                  </button>
                </div>
              </Show>
            </div>

            {/* Expenses Header */}
            <div class="section-heading">
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <h2 style="margin: 0;">Rincian Pengeluaran</h2>
                <Show when={talanganCount() > 0 || expenseFilter() === 'talangan'}>
                  <div class="view-toggle-group" role="group" aria-label="Filter pengeluaran">
                    <button
                      type="button"
                      class={`view-toggle-btn ${expenseFilter() === 'all' ? 'active' : ''}`}
                      style="width: auto; padding: 0 0.625rem; font-size: 0.75rem; font-weight: 600;"
                      onClick={() => setExpenseFilter('all')}
                    >
                      Semua
                    </button>
                    <button
                      type="button"
                      class={`view-toggle-btn ${expenseFilter() === 'talangan' ? 'active' : ''}`}
                      style="width: auto; padding: 0 0.625rem; font-size: 0.75rem; font-weight: 600;"
                      onClick={() => setExpenseFilter('talangan')}
                    >
                      Talangan ({talanganCount()})
                    </button>
                  </div>
                </Show>
              </div>
              <button
                type="button"
                class="btn btn-sm btn-primary"
                onClick={() => { setEditingExpense(null); setShowForm(true); }}
              >
                <PlusIcon size={14} /> Tambah
              </button>
            </div>

            {/* Grouped Expenses List */}
            <Show
              when={!expenses.loading && expenses()}
              fallback={
                <div class="category-group-card" style="padding: 1rem;">
                  <div class="skeleton" style="height: 16px; width: 40%; margin-bottom: 0.75rem;" />
                  <div class="skeleton" style="height: 44px; width: 100%; margin-bottom: 0.5rem;" />
                  <div class="skeleton" style="height: 44px; width: 100%;" />
                </div>
              }
            >
              <Show when={paymentMethodBreakdown().length > 1}>
                <div style="display: flex; gap: 0.375rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
                  <For each={paymentMethodBreakdown()}>
                    {([method, total]) => (
                      <span class={getPaymentBadgeClass(method)} style="font-size: 0.75rem;">
                        {method}: <strong class="amount" style="margin-left: 0.25rem;">{formatRp(total)}</strong>
                      </span>
                    )}
                  </For>
                </div>
              </Show>
              <Show
                when={filteredExpenses().length > 0}
                fallback={
                  <div class="empty-state">
                    <div class="empty-state-icon">
                      <ReceiptIcon size={22} />
                    </div>
                    <h3 style="font-size: 0.9375rem; margin-bottom: 0.25rem;">Belum ada pengeluaran</h3>
                    <p style="font-size: 0.8125rem; margin-bottom: 1.25rem;">Catat pengeluaran perjalanan dinas sekarang.</p>
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      onClick={() => { setEditingExpense(null); setShowForm(true); }}
                    >
                      <PlusIcon size={14} /> Tambah Pengeluaran
                    </button>
                  </div>
                }
              >
                <For each={Object.entries(groupedExpenses())}>
                  {([category, exps]) => (
                    <div class="category-group-card">
                      <div class="category-group-inner">
                        <div class="category-group-header">
                          <span class="category-group-title">{category}</span>
                          <span class="category-group-total amount">{formatRp(getCategoryTotal(exps))}</span>
                        </div>
                        <For each={exps}>
                          {(exp) => (
                            <div class="expense-row-item">
                              <div style="flex: 1; min-width: 0;">
                                <div class="expense-row-desc">{exp.deskripsi || '-'}</div>
                                <div class="expense-row-meta">
                                  <span>{formatDateIndo(exp.tanggal)}</span>
                                  <span>·</span>
                                  <span class={getPaymentBadgeClass(exp.payment_method_nama)}>
                                    {exp.payment_method_nama}
                                  </span>
                                </div>
                              </div>
                              <div style="display: flex; align-items: center; gap: 0.5rem;">
                                <Show
                                  when={exp.jumlah > 0}
                                  fallback={<span class="badge badge-orange">Nominal belum pasti</span>}
                                >
                                  <span class="expense-row-amount amount">{formatRp(exp.jumlah)}</span>
                                </Show>
                                <Show when={exp.can_edit !== false}>
                                  <button
                                    type="button"
                                    class="btn-icon-subtle"
                                    onClick={() => openEdit(exp)}
                                    title="Edit"
                                    aria-label="Edit pengeluaran"
                                  >
                                    <EditIcon size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    class="btn-icon-subtle"
                                    style="color: var(--rose);"
                                    onClick={() => handleDeleteExpense(exp)}
                                    title="Hapus"
                                    aria-label="Hapus pengeluaran"
                                  >
                                    <TrashIcon size={14} />
                                  </button>
                                </Show>
                              </div>
                            </div>
                          )}
                        </For>
                      </div>
                    </div>
                  )}
                </For>
              </Show>
            </Show>
          </>
        )}
      </Show>

      {/* Floating Action Dock (Elevated above bottom navigation dock) */}
      <div class="floating-action-dock">
        <button
          type="button"
          class="btn-floating-expense"
          onClick={() => { setEditingExpense(null); setShowForm(true); }}
        >
          <PlusIcon size={18} strokeWidth={2.5} />
          <span>Catat Pengeluaran</span>
        </button>
      </div>

      {/* Modal Expense Form */}
      <Show when={showForm()}>
        <ExpenseForm
          tripId={params.id!}
          expense={editingExpense()}
          defaultDate={getInitialExpenseDate()}
          onClose={() => { setShowForm(false); setEditingExpense(null); }}
          onSaved={handleExpenseSaved}
        />
      </Show>

      <ConfirmModal
        open={!!confirmState()}
        title={confirmState()?.title || ''}
        message={confirmState()?.message || ''}
        confirmLabel="Hapus"
        danger
        loading={deleting()}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};

export default TripDetail;
