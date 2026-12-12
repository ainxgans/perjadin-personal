import { Component, createSignal, createResource, onMount, onCleanup, Show, For } from 'solid-js';
import { useParams, useNavigate, A } from '@solidjs/router';
import {
  getTrip,
  getExpenses,
  getTripComponents,
  updateTrip,
  updateTripComponents,
  deleteTrip,
  deleteExpense,
  type Expense,
  type TripComponent,
  type MonitaParseResult,
} from '../api';
import StatusBadge from '../components/StatusBadge';
import ExpenseForm from '../components/ExpenseForm';
import ConfirmModal from '../components/ConfirmModal';
import CurrencyInput from '../components/CurrencyInput';
import MonitaPasteModal from '../components/MonitaPasteModal';
import { toast } from '../store/toast';
import {
  ArrowLeftIcon,
  EditIcon,
  TrashIcon,
  PlusIcon,
  ReceiptIcon,
  CalendarIcon,
  MapPinIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileTextIcon,
  XIcon,
  MoreHorizontalIcon,
  PrinterIcon,
  ChevronDownIcon,
} from '../components/Icons';
import { formatDateIndo, formatTripDateIndo, getTodayWIB } from '../utils/date';
import { formatRp, formatSignedRp } from '../store/privacy';

const getPaymentTextClass = (exp: Expense) => {
  const bt = exp.payment_method_billing_type;
  if (bt === 'koperasi') return 'text-emerald';
  if (bt === 'talangan') return 'text-amber';
  const m = (exp.payment_method_nama || '').toLowerCase();
  if (m.includes('koperasi')) return 'text-emerald';
  if (m.includes('talangan')) return 'text-amber';
  return '';
};

const isTalanganExpense = (exp: Expense) => {
  if (exp.payment_method_billing_type) return exp.payment_method_billing_type === 'talangan';
  return (exp.payment_method_nama || '').toLowerCase().includes('talangan');
};

const TripDetail: Component = () => {
  const params = useParams();
  const navigate = useNavigate();
  const [trip, { refetch: refetchTrip, mutate: mutateTrip }] = createResource(() => params.id, getTrip);
  const [expenses, { refetch: refetchExpenses, mutate: mutateExpenses }] = createResource(() => params.id, getExpenses);
  const [components, { refetch: refetchComponents, mutate: mutateComponents }] = createResource(() => params.id, getTripComponents);

  let overflowRef: HTMLDivElement | undefined;

  onMount(() => {
    const onRefresh = () => {
      refetchTrip();
      refetchExpenses();
      refetchComponents();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showOverflow()) setShowOverflow(false);
        if (showPayoutModal() && !savingPayout()) setShowPayoutModal(false);
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (showOverflow() && overflowRef && !overflowRef.contains(e.target as Node)) {
        setShowOverflow(false);
      }
    };
    window.addEventListener('perjadin:refresh', onRefresh);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onDocClick);
    onCleanup(() => {
      window.removeEventListener('perjadin:refresh', onRefresh);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onDocClick);
    });
  });

  const [showForm, setShowForm] = createSignal(false);
  const [editingExpense, setEditingExpense] = createSignal<Expense | null>(null);
  const [prefillExpense, setPrefillExpense] = createSignal<Partial<Expense> | null>(null);
  const [showOverflow, setShowOverflow] = createSignal(false);
  const [showComponentsAcc, setShowComponentsAcc] = createSignal(false);
  const [showAdminAcc, setShowAdminAcc] = createSignal(false);
  const [showMonitaModal, setShowMonitaModal] = createSignal(false);
  const [savingComponents, setSavingComponents] = createSignal(false);
  const [addingComp, setAddingComp] = createSignal(false);
  const [newCompLabel, setNewCompLabel] = createSignal('');
  const [newCompAmount, setNewCompAmount] = createSignal('');
  const [newCompTarget, setNewCompTarget] = createSignal<'rekening_saya' | 'koperasi'>('rekening_saya');
  const [copiedLink, setCopiedLink] = createSignal(false);
  const [copiedDest, setCopiedDest] = createSignal(false);
  const [updatingStatus, setUpdatingStatus] = createSignal(false);
  const [showPayoutModal, setShowPayoutModal] = createSignal(false);
  const [payoutAmount, setPayoutAmount] = createSignal('');
  const [payoutDate, setPayoutDate] = createSignal('');
  const [payoutNote, setPayoutNote] = createSignal('');
  const [savingPayout, setSavingPayout] = createSignal(false);
  const [confirmState, setConfirmState] = createSignal<{
    type: 'trip' | 'expense';
    id: string;
    title: string;
    message: string;
  } | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const saveComponentsList = async (nextList: TripComponent[], metadata?: { jenis_dinas?: any; nomor_st?: string; nomor_spd?: string; nomor_spb?: string; kode_akun?: string }) => {
    const t = trip();
    if (!t || savingComponents()) return;
    setSavingComponents(true);
    try {
      const res = await updateTripComponents(t.id, {
        components: nextList,
        ...metadata,
      });
      mutateComponents(res.components);
      await refetchTrip();
      toast.success('Rincian komponen diperbarui');
    } catch (err: any) {
      toast.error(err?.message || 'Gagal memperbarui komponen');
    } finally {
      setSavingComponents(false);
    }
  };

  const handleToggleComponentTarget = (idx: number) => {
    const list = components() || [];
    const next = list.map((c, i) =>
      i === idx
        ? { ...c, payout_target: (c.payout_target === 'koperasi' ? 'rekening_saya' : 'koperasi') as 'rekening_saya' | 'koperasi' }
        : c
    );
    void saveComponentsList(next);
  };

  const handleDeleteComponent = (idx: number) => {
    const list = components() || [];
    const next = list.filter((_, i) => i !== idx);
    void saveComponentsList(next);
  };

  const handleAddInlineComponent = async (e: Event) => {
    e.preventDefault();
    const label = newCompLabel().trim();
    const amt = parseInt(newCompAmount() || '0', 10) || 0;
    if (!label || amt <= 0) return;
    const list = components() || [];
    const next: TripComponent[] = [
      ...list,
      {
        component_type: 'lainnya',
        label,
        qty: 1,
        unit_amount: amt,
        total_amount: amt,
        payout_target: newCompTarget(),
        source: 'manual',
      },
    ];
    await saveComponentsList(next);
    setNewCompLabel('');
    setNewCompAmount('');
    setNewCompTarget('rekening_saya');
    setAddingComp(false);
  };

  const handleApplyMonita = async (res: MonitaParseResult) => {
    setShowMonitaModal(false);
    await saveComponentsList(res.components, {
      jenis_dinas: res.jenis_dinas,
      nomor_st: res.nomor_st || undefined,
      nomor_spd: res.nomor_spd || undefined,
      nomor_spb: res.nomor_spb || undefined,
      kode_akun: res.kode_akun || undefined,
    });
    setShowComponentsAcc(true);
  };

  const openPayoutModal = () => {
    const t = trip();
    if (!t) return;
    setPayoutAmount(t.uang_dinas != null ? String(t.uang_dinas) : '');
    setPayoutDate(t.tanggal_dibayar || getTodayWIB());
    setPayoutNote(t.settlement_note || '');
    setShowPayoutModal(true);
  };

  const handleSavePayout = async (e: Event) => {
    e.preventDefault();
    const t = trip();
    if (!t || savingPayout()) return;
    const amt = payoutAmount() ? parseInt(payoutAmount()) : null;
    if (amt !== null && (isNaN(amt) || amt < 0)) {
      toast.error('Nominal uang masuk harus >= 0');
      return;
    }
    setSavingPayout(true);
    try {
      const payload: any = {
        status: 'lunas',
        tanggal_dibayar: payoutDate() || getTodayWIB(),
        settlement_note: payoutNote(),
      };
      if (amt !== null) {
        payload.uang_dinas = amt;
      }
      const updated = await updateTrip(t.id, payload);
      mutateTrip(updated);
      setShowPayoutModal(false);
      toast.success('Pencairan dicatat dan perjalanan selesai');
    } catch (err: any) {
      toast.error(err?.message || 'Gagal mencatat pencairan');
    } finally {
      setSavingPayout(false);
    }
  };

  const handleStatusChange = async (newStatus: string, selectEl?: HTMLSelectElement) => {
    const t = trip();
    if (!t || updatingStatus() || newStatus === t.status) return;
    if (newStatus === 'lunas' && t.uang_dinas == null) {
      if (selectEl) selectEl.value = t.status;
      openPayoutModal();
      return;
    }
    setUpdatingStatus(true);
    try {
      const payload: any = { status: newStatus };
      if (newStatus === 'lunas' && !t.tanggal_dibayar) {
        payload.tanggal_dibayar = getTodayWIB();
      }
      const updated = await updateTrip(t.id, payload);
      mutateTrip(updated);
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
    const today = getTodayWIB();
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
        mutateExpenses((prev) => (prev || []).filter((e) => e.id !== target.id));
        toast.success('Pengeluaran dihapus');
        setConfirmState(null);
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
    setPrefillExpense(null);
    refetchExpenses();
    refetchTrip();
    toast.success(wasEdit ? 'Pengeluaran diperbarui' : 'Pengeluaran ditambahkan');
  };

  const openEdit = (exp: Expense) => {
    setPrefillExpense(null);
    setEditingExpense(exp);
    setShowForm(true);
  };

  const openDuplicate = (exp: Expense) => {
    setEditingExpense(null);
    setPrefillExpense({
      category_id: exp.category_id,
      payment_method_id: exp.payment_method_id,
      deskripsi: exp.deskripsi,
      jumlah: exp.jumlah,
    });
    setShowForm(true);
  };

  const filteredExpenses = () => {
    const exps = expenses() || [];
    if (expenseFilter() === 'talangan') {
      return exps.filter(isTalanganExpense);
    }
    return exps;
  };

  const talanganCount = () => (expenses() || []).filter(isTalanganExpense).length;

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
      <div class="detail-back-bar" style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1.25rem;">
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
                    {t().uang_dinas != null ? 'Uang Cair' : 'Est. Masuk Rekening'}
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
                  <div class="detail-hero-stat-label">Keluar Pribadi</div>
                  <div class="detail-hero-stat-val amount">{formatRp(t().pengeluaran_pribadi ?? t().total_pengeluaran)}</div>
                </div>
                <div>
                  <div class="detail-hero-stat-label">
                    {t().uang_dinas != null ? 'Sisa Bersih' : 'Est. Sisa Bersih'}
                  </div>
                  <Show
                    when={t().uang_dinas != null}
                    fallback={
                      <Show
                        when={t().nominal_monita != null}
                        fallback={
                          <div class="detail-hero-stat-val" style="color: var(--text-muted); font-weight: 600;">
                            Belum cair
                          </div>
                        }
                      >
                        {(() => {
                          const estBersih = () =>
                            t().nominal_monita! - (t().pengeluaran_pribadi ?? t().total_pengeluaran);
                          return (
                            <div class={`detail-hero-stat-val amount ${estBersih() >= 0 ? 'text-sky' : 'text-rose'}`}>
                              {formatSignedRp(estBersih())}
                            </div>
                          );
                        })()}
                      </Show>
                    }
                  >
                    {(() => {
                      const bersih = () =>
                        t().uang_bersih ?? t().uang_dinas! - (t().pengeluaran_pribadi ?? t().total_pengeluaran);
                      return (
                        <div class={`detail-hero-stat-val amount ${bersih() >= 0 ? 'text-emerald' : 'text-rose'}`}>
                          {formatSignedRp(bersih())}
                        </div>
                      );
                    })()}
                  </Show>
                </div>
              </div>

              <Show when={t().uang_dinas != null && t().nominal_monita != null && t().nominal_monita !== t().uang_dinas}>
                <div style="font-size: var(--text-sm); color: var(--text-muted); margin-top: 0.5rem;">
                  Selisih cair vs estimasi:{' '}
                  <strong class={`amount ${t().uang_dinas! - t().nominal_monita! >= 0 ? 'text-emerald' : 'text-rose'}`}>
                    {formatSignedRp(t().uang_dinas! - t().nominal_monita!)}
                  </strong>
                </div>
              </Show>

              {/* Accordion 1: Rincian Hak & Perhitungan SPB */}
              <div class="detail-accordion">
                <button
                  type="button"
                  class="detail-accordion-trigger"
                  aria-expanded={showComponentsAcc()}
                  onClick={() => setShowComponentsAcc((v) => !v)}
                >
                  <div style="min-width: 0;">
                    <div class="detail-accordion-title">Rincian Hak &amp; Perhitungan SPB</div>
                    <div class="detail-accordion-sub amount">
                      {t().nominal_monita != null ? `Est. Masuk ${formatRp(t().nominal_monita!)}` : 'Belum ada estimasi'}
                      {(t().total_spb ?? 0) > 0 && (t().total_spb ?? 0) !== (t().nominal_monita ?? 0)
                        ? ` · Total SPB ${formatRp(t().total_spb!)}`
                        : ''}
                      {(t().talangan_koperasi ?? 0) > 0
                        ? ` · Koperasi ${formatRp(t().talangan_koperasi!)}`
                        : ''}
                    </div>
                  </div>
                  <ChevronDownIcon
                    size={16}
                    style={showComponentsAcc() ? 'transform: rotate(180deg); transition: transform 150ms ease; flex-shrink: 0;' : 'transition: transform 150ms ease; flex-shrink: 0;'}
                  />
                </button>

                <Show when={showComponentsAcc()}>
                  <div class="detail-accordion-body">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-bottom: 0.75rem; flex-wrap: wrap;">
                      <span style="font-size: 0.75rem; color: var(--text-muted);">
                        Ketuk label Rekening / Koperasi untuk memindahkan tanggungan
                      </span>
                      <Show when={t().is_owner}>
                        <button
                          type="button"
                          class="btn btn-sm btn-outline"
                          onClick={() => setShowMonitaModal(true)}
                        >
                          <CopyIcon size={13} /> Tempel dari Monita
                        </button>
                      </Show>
                    </div>

                    <Show
                      when={(components() || []).length > 0}
                      fallback={
                        <p style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: 0.75rem;">
                          Belum ada rincian komponen. Tempel dari Monita atau tambah manual.
                        </p>
                      }
                    >
                      <div class="component-list">
                        <For each={components() || []}>
                          {(comp, idx) => (
                            <div class="component-row">
                              <div style="min-width: 0; flex: 1;">
                                <div style="font-size: var(--text-sm); font-weight: 600; color: var(--text-primary);">
                                  {comp.label}
                                </div>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">
                                  {comp.qty > 1 ? `${comp.qty} × ${formatRp(comp.unit_amount)} · ` : ''}
                                  {comp.source === 'monita' ? 'Monita' : comp.source === 'auto_history' ? 'Histori' : comp.source === 'auto_sbm' ? 'SBM' : 'Manual'}
                                </div>
                              </div>
                              <div style="display: flex; align-items: center; gap: 0.5rem;">
                                <button
                                  type="button"
                                  class={`payout-pill ${comp.payout_target === 'koperasi' ? 'koperasi' : 'rekening'}`}
                                  disabled={!t().is_owner || savingComponents()}
                                  onClick={() => handleToggleComponentTarget(idx())}
                                  title="Ketuk untuk ubah ke Koperasi / Masuk Rekening"
                                >
                                  {comp.payout_target === 'koperasi' ? 'Koperasi' : 'Masuk Rekening'}
                                </button>
                                <span class="amount" style="font-size: var(--text-sm); font-weight: 700;">
                                  {formatRp(comp.total_amount)}
                                </span>
                                <Show when={t().is_owner}>
                                  <button
                                    type="button"
                                    class="btn-icon-subtle"
                                    style="color: var(--rose);"
                                    disabled={savingComponents()}
                                    onClick={() => handleDeleteComponent(idx())}
                                    aria-label="Hapus komponen"
                                  >
                                    <TrashIcon size={13} />
                                  </button>
                                </Show>
                              </div>
                            </div>
                          )}
                        </For>
                      </div>
                    </Show>

                    <Show when={t().is_owner}>
                      <Show
                        when={addingComp()}
                        fallback={
                          <button
                            type="button"
                            class="btn btn-sm btn-outline"
                            style="margin-top: 0.5rem;"
                            onClick={() => setAddingComp(true)}
                          >
                            <PlusIcon size={13} /> Tambah Komponen
                          </button>
                        }
                      >
                        <form onSubmit={handleAddInlineComponent} style="margin-top: 0.75rem; display: flex; flex-direction: column; gap: 0.5rem; padding-top: 0.625rem; border-top: 1px solid var(--border-subtle);">
                          <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                            <input
                              class="form-control"
                              style="flex: 1; min-width: 150px; min-height: 36px; font-size: var(--text-sm);"
                              placeholder="Nama komponen (misal: Hotel)"
                              value={newCompLabel()}
                              onInput={(e) => setNewCompLabel(e.currentTarget.value)}
                              required
                            />
                            <CurrencyInput
                              compact
                              value={newCompAmount()}
                              onInput={setNewCompAmount}
                              placeholder="Nominal"
                            />
                            <select
                              class="form-control"
                              style="width: auto; min-height: 36px; font-size: var(--text-sm);"
                              value={newCompTarget()}
                              onChange={(e) => setNewCompTarget(e.currentTarget.value as 'rekening_saya' | 'koperasi')}
                            >
                              <option value="rekening_saya">Masuk Rekening</option>
                              <option value="koperasi">Koperasi</option>
                            </select>
                          </div>
                          <div style="display: flex; gap: 0.5rem; justify-content: flex-end;">
                            <button type="button" class="btn btn-sm btn-outline" onClick={() => setAddingComp(false)}>
                              Batal
                            </button>
                            <button type="submit" class="btn btn-sm btn-primary" disabled={savingComponents()}>
                              Simpan
                            </button>
                          </div>
                        </form>
                      </Show>
                    </Show>
                  </div>
                </Show>
              </div>

              {/* Accordion 2: Info Administrasi & Dokumen */}
              <div class="detail-accordion">
                <button
                  type="button"
                  class="detail-accordion-trigger"
                  aria-expanded={showAdminAcc()}
                  onClick={() => setShowAdminAcc((v) => !v)}
                >
                  <div style="min-width: 0;">
                    <div class="detail-accordion-title">Info Administrasi &amp; Dokumen</div>
                    <div class="detail-accordion-sub">
                      {t().jenis_dinas === 'fullboard' ? 'Fullboard / Rapat' : t().jenis_dinas === 'dalam_kota' ? 'Dalam Kota' : 'Dinas Biasa'}
                      {t().nomor_st ? ` · ST ${t().nomor_st}` : ''}
                      {t().nomor_spb ? ` · ${t().nomor_spb}` : ''}
                      {t().dokumen_url ? ' · PDF' : ''}
                    </div>
                  </div>
                  <ChevronDownIcon
                    size={16}
                    style={showAdminAcc() ? 'transform: rotate(180deg); transition: transform 150ms ease; flex-shrink: 0;' : 'transition: transform 150ms ease; flex-shrink: 0;'}
                  />
                </button>

                <Show when={showAdminAcc()}>
                  <div class="detail-accordion-body">
                    <div class="detail-meta-list" style="margin-top: 0; padding-top: 0; border-top: none;">
                      <Show when={t().nomor_st}>
                        <div class="detail-meta-row">
                          <span class="detail-meta-key">Nomor ST</span>
                          <strong>{t().nomor_st}</strong>
                        </div>
                      </Show>
                      <Show when={t().nomor_spd}>
                        <div class="detail-meta-row">
                          <span class="detail-meta-key">Nomor SPD</span>
                          <strong>{t().nomor_spd}</strong>
                        </div>
                      </Show>
                      <Show when={t().nomor_spb}>
                        <div class="detail-meta-row">
                          <span class="detail-meta-key">Nomor SPB / SPP-SPM</span>
                          <strong>{t().nomor_spb}</strong>
                        </div>
                      </Show>
                      <Show when={t().kode_akun}>
                        <div class="detail-meta-row">
                          <span class="detail-meta-key">Kode Akun</span>
                          <strong>{t().kode_akun}</strong>
                        </div>
                      </Show>
                      <Show when={t().lokasi_acara}>
                        <div class="detail-meta-location">
                          <MapPinIcon size={14} style="color: var(--accent); flex-shrink: 0; margin-top: 2px;" />
                          <span>{t().lokasi_acara}</span>
                        </div>
                      </Show>
                    </div>

                    <Show when={t().lokasi_acara || t().tujuan || t().dokumen_url || t().link_monita}>
                      <div class="detail-utility-links">
                        <Show when={t().lokasi_acara || t().tujuan}>
                          {(() => {
                            const addr = () => t().lokasi_acara?.trim() || t().tujuan;
                            return (
                              <>
                                <a
                                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr())}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  class="btn btn-sm btn-outline detail-utility-btn"
                                >
                                  <MapPinIcon size={14} />
                                  <span>Buka di Maps</span>
                                </a>
                                <button
                                  type="button"
                                  class="btn btn-sm btn-secondary detail-utility-btn"
                                  onClick={() => handleCopyDestination(addr())}
                                  title="Salin alamat lokasi"
                                >
                                  <Show when={copiedDest()} fallback={<><CopyIcon size={14} /><span>Salin Alamat</span></>}>
                                    <CheckIcon size={14} style="color: var(--emerald);" />
                                    <span class="text-emerald">Tersalin!</span>
                                  </Show>
                                </button>
                              </>
                            );
                          })()}
                        </Show>

                        <Show when={t().dokumen_url}>
                          <a
                            href={`/api/trips/${t().id}/dokumen`}
                            target="_blank"
                            rel="noopener noreferrer"
                            class="btn btn-sm btn-outline detail-utility-btn detail-utility-doc"
                          >
                            <FileTextIcon size={14} />
                            <span class="detail-utility-truncate">
                              {t().dokumen_nama || 'Dokumen Surat Tugas (PDF)'}
                            </span>
                          </a>
                        </Show>

                        <Show when={t().link_monita}>
                          <a
                            href={normalizeUrl(t().link_monita)}
                            target="_blank"
                            rel="noopener noreferrer"
                            class="btn btn-sm btn-outline detail-utility-btn"
                          >
                            <ExternalLinkIcon size={14} />
                            <span>Transaksi Monita</span>
                          </a>
                          <button
                            type="button"
                            class="btn btn-sm btn-secondary detail-utility-btn"
                            onClick={() => handleCopyLink(t().link_monita)}
                            title="Salin tautan Monita"
                          >
                            <Show when={copiedLink()} fallback={<><CopyIcon size={14} /><span>Salin Link</span></>}>
                              <CheckIcon size={14} style="color: var(--emerald);" />
                              <span class="text-emerald">Tersalin!</span>
                            </Show>
                          </button>
                        </Show>
                      </div>
                    </Show>

                    <Show when={t().catatan}>
                      <div class="detail-note-block">
                        <div class="detail-note-title">Catatan perjalanan</div>
                        {t().catatan}
                      </div>
                    </Show>

                    <Show when={t().settlement_note}>
                      <div class="detail-note-block">
                        <div class="detail-note-title">Catatan pencairan / klaim</div>
                        {t().settlement_note}
                      </div>
                    </Show>
                  </div>
                </Show>
              </div>

              <div class="detail-hero-actions">
                <Show when={t().is_owner}>
                  <Show when={t().status === 'berlangsung'}>
                    <button
                      type="button"
                      class="btn btn-sm btn-primary"
                      disabled={updatingStatus()}
                      onClick={() => handleStatusChange('selesai')}
                    >
                      <CheckIcon size={13} /> Urus Berkas
                    </button>
                  </Show>
                  <Show when={t().status === 'selesai'}>
                    <button
                      type="button"
                      class="btn btn-sm btn-primary"
                      disabled={updatingStatus()}
                      onClick={() => handleStatusChange('diajukan')}
                    >
                      <CheckIcon size={13} /> Ajukan Pembayaran
                    </button>
                  </Show>
                  <Show when={t().status === 'diajukan' || (t().status !== 'berlangsung' && t().status !== 'selesai' && t().status !== 'lunas' && t().uang_dinas == null)}>
                    <button
                      type="button"
                      class="btn btn-sm btn-primary"
                      onClick={openPayoutModal}
                    >
                      <CheckIcon size={13} /> Catat Uang Cair
                    </button>
                  </Show>
                  <Show when={t().status === 'lunas'}>
                    <button
                      type="button"
                      class="btn btn-sm btn-primary"
                      onClick={() => window.print()}
                    >
                      <PrinterIcon size={14} /> Cetak Ringkasan
                    </button>
                  </Show>
                </Show>

                <Show when={!t().is_owner || t().status !== 'lunas'}>
                  <button
                    type="button"
                    class="btn btn-sm btn-secondary"
                    onClick={() => window.print()}
                  >
                    <PrinterIcon size={14} /> Cetak
                  </button>
                </Show>

                <Show when={t().is_owner}>
                  <div class="overflow-menu-wrap" ref={overflowRef}>
                    <button
                      type="button"
                      class="btn btn-sm btn-secondary"
                      aria-haspopup="menu"
                      aria-expanded={showOverflow()}
                      aria-label="Opsi lainnya"
                      onClick={() => setShowOverflow((v) => !v)}
                    >
                      <MoreHorizontalIcon size={15} />
                    </button>
                    <Show when={showOverflow()}>
                      <div class="overflow-menu" role="menu">
                        <div class="overflow-menu-label">Ubah Status</div>
                        <div style="padding: 0.25rem 0.375rem;">
                          <select
                            class="form-control detail-status-select"
                            aria-label="Ubah status perjalanan"
                            value={t().status}
                            disabled={updatingStatus()}
                            onChange={(e) => {
                              setShowOverflow(false);
                              handleStatusChange(e.currentTarget.value, e.currentTarget);
                            }}
                          >
                            <option value="berlangsung">Berlangsung</option>
                            <option value="selesai">Urus Berkas</option>
                            <option value="diajukan">Menunggu Cair</option>
                            <option value="lunas">Lunas</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          class="overflow-menu-item"
                          role="menuitem"
                          onClick={() => {
                            setShowOverflow(false);
                            openPayoutModal();
                          }}
                        >
                          <CheckIcon size={14} />
                          <span>{t().uang_dinas != null ? 'Edit Uang Cair' : 'Catat Uang Cair'}</span>
                        </button>
                        <A
                          href={'/trips/' + params.id + '/edit'}
                          class="overflow-menu-item"
                          role="menuitem"
                          onClick={() => setShowOverflow(false)}
                        >
                          <EditIcon size={14} />
                          <span>Edit Perjalanan</span>
                        </A>
                        <div class="overflow-menu-divider" />
                        <button
                          type="button"
                          class="overflow-menu-item danger"
                          role="menuitem"
                          onClick={() => {
                            setShowOverflow(false);
                            handleDeleteTrip();
                          }}
                        >
                          <TrashIcon size={14} />
                          <span>Hapus Perjalanan</span>
                        </button>
                      </div>
                    </Show>
                  </div>
                </Show>
              </div>
            </div>

            {/* Expenses Header */}
            <div class="section-heading">
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <h2 style="margin: 0;">Rincian Pengeluaran</h2>
                <Show when={talanganCount() > 0 || expenseFilter() === 'talangan'}>
                  <div class="view-toggle-group" role="group" aria-label="Filter pengeluaran">
                    <button
                      type="button"
                      class={`view-toggle-btn detail-filter-tab ${expenseFilter() === 'all' ? 'active' : ''}`}
                      onClick={() => setExpenseFilter('all')}
                    >
                      Semua
                    </button>
                    <button
                      type="button"
                      class={`view-toggle-btn detail-filter-tab ${expenseFilter() === 'talangan' ? 'active' : ''}`}
                      onClick={() => setExpenseFilter('talangan')}
                    >
                      Talangan ({talanganCount()})
                    </button>
                  </div>
                </Show>
              </div>
              <button
                type="button"
                class="btn btn-sm btn-primary desktop-only-btn"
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
                <div class="payment-summary-strip">
                  <For each={paymentMethodBreakdown()}>
                    {([method, total], idx) => (
                      <>
                        <Show when={idx() > 0}>
                          <span class="payment-summary-sep" aria-hidden="true">·</span>
                        </Show>
                        <span class="payment-summary-item">
                          <span class="payment-summary-label">{method}:</span>{' '}
                          <strong class="amount">{formatRp(total)}</strong>
                        </span>
                      </>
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
                                  <span class={getPaymentTextClass(exp)} style="font-weight: 600;">
                                    {exp.payment_method_nama}
                                  </span>
                                </div>
                              </div>
                              <div style="display: flex; align-items: center; gap: 0.5rem;">
                                <Show
                                  when={exp.jumlah > 0}
                                  fallback={<span class="expense-pending-label">Nominal belum pasti</span>}
                                >
                                  <span class="expense-row-amount amount">{formatRp(exp.jumlah)}</span>
                                </Show>
                                <div class="expense-row-actions" style="display: flex; align-items: center; gap: 0.25rem;">
                                  <button
                                    type="button"
                                    class="btn-icon-subtle"
                                    onClick={() => openDuplicate(exp)}
                                    title="Duplikasi"
                                    aria-label="Duplikasi pengeluaran"
                                  >
                                    <CopyIcon size={14} />
                                  </button>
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
          prefill={prefillExpense()}
          defaultDate={getInitialExpenseDate()}
          onClose={() => { setShowForm(false); setEditingExpense(null); setPrefillExpense(null); }}
          onSaved={handleExpenseSaved}
        />
      </Show>

      {/* Modal Quick Payout */}
      <Show when={showPayoutModal() && trip()}>
        {(t) => {
          const previewNet = () => {
            const val = parseInt(payoutAmount());
            if (isNaN(val)) return null;
            return val - (t().pengeluaran_pribadi ?? t().total_pengeluaran);
          };
          return (
            <div
              class="modal-overlay"
              role="dialog"
              aria-modal="true"
              aria-labelledby="payout-modal-title"
              onClick={(e) => {
                if (e.target === e.currentTarget && !savingPayout()) setShowPayoutModal(false);
              }}
            >
              <div class="modal-content">
                <div class="modal-handle" />
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                  <h3 id="payout-modal-title" class="modal-title" style="margin: 0;">
                    Catat Uang Cair
                  </h3>
                  <button
                    type="button"
                    class="btn-icon-subtle"
                    onClick={() => setShowPayoutModal(false)}
                    aria-label="Tutup"
                  >
                    <XIcon size={18} />
                  </button>
                </div>

                <form onSubmit={handleSavePayout} class="modal-form-body">
                  <div class="form-group">
                    <label for="quick-uang-masuk">Uang Cair ke Rekening</label>
                    <CurrencyInput
                      id="quick-uang-masuk"
                      large
                      allowEmpty
                      value={payoutAmount()}
                      onInput={setPayoutAmount}
                      placeholder="0"
                    />
                    <p class="form-hint">
                      Nominal final yang cair ke rekening setelah potongan hotel atau koperasi.
                    </p>
                  </div>

                  <Show when={previewNet() !== null}>
                    <div class="detail-meta-row" style="margin-bottom: 1rem; padding: 0.625rem 0.75rem; background: var(--bg-canvas); border-radius: 10px;">
                      <span class="detail-meta-key">Pratinjau Sisa Bersih</span>
                      <strong class={`amount ${previewNet()! >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {formatRp(previewNet()!)}
                      </strong>
                    </div>
                  </Show>

                  <div class="form-group">
                    <label for="quick-tgl-cair">Tanggal Cair</label>
                    <input
                      id="quick-tgl-cair"
                      type="date"
                      class="form-control"
                      value={payoutDate()}
                      onInput={(e) => setPayoutDate(e.currentTarget.value)}
                      required
                    />
                  </div>

                  <div class="form-group">
                    <label for="quick-settlement-note">Catatan Pencairan (Opsional)</label>
                    <textarea
                      id="quick-settlement-note"
                      class="form-control"
                      rows="2"
                      value={payoutNote()}
                      onInput={(e) => setPayoutNote(e.currentTarget.value)}
                      placeholder="Misal: potong hotel dari koperasi..."
                      style="resize: vertical;"
                    />
                  </div>

                  <div class="form-actions modal-form-actions">
                    <button
                      type="button"
                      class="btn btn-outline"
                      onClick={() => setShowPayoutModal(false)}
                      disabled={savingPayout()}
                    >
                      Batal
                    </button>
                    <button type="submit" class="btn btn-primary" disabled={savingPayout()}>
                      {savingPayout() ? 'Menyimpan...' : 'Simpan & Selesai'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        }}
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

      <MonitaPasteModal
        open={showMonitaModal()}
        onClose={() => setShowMonitaModal(false)}
        onApply={handleApplyMonita}
      />
    </div>
  );
};

export default TripDetail;
