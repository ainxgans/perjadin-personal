import { Component, createSignal, createResource, createEffect, Show, For, onMount, onCleanup } from 'solid-js';
import { getCategories, getPaymentMethods, createExpense, updateExpense, type Expense } from '../api';
import { XIcon } from './Icons';
import CurrencyInput from './CurrencyInput';
import { getTodayWIB } from '../utils/date';

const LAST_CAT_KEY = 'perjadin_last_category_id';
const LAST_PM_KEY = 'perjadin_last_pm_id';

const ExpenseForm: Component<{
  tripId: string;
  expense: Expense | null;
  prefill?: Partial<Expense> | null;
  defaultDate?: string;
  onClose: () => void;
  onSaved: () => void;
}> = (props) => {
  const isEdit = !!props.expense;
  const [categories] = createResource(getCategories);
  const [paymentMethods] = createResource(getPaymentMethods);

  const [categoryId, setCategoryId] = createSignal(props.expense?.category_id || props.prefill?.category_id || '');
  const [pmId, setPmId] = createSignal(props.expense?.payment_method_id || props.prefill?.payment_method_id || '');
  const [deskripsi, setDeskripsi] = createSignal(props.expense?.deskripsi || props.prefill?.deskripsi || '');
  const [jumlah, setJumlah] = createSignal(
    props.expense?.jumlah != null && props.expense.jumlah > 0
      ? String(props.expense.jumlah)
      : props.prefill?.jumlah != null && props.prefill.jumlah > 0
      ? String(props.prefill.jumlah)
      : ''
  );
  const [belumPasti, setBelumPasti] = createSignal(
    props.expense ? props.expense.jumlah === 0 : false
  );
  const [tanggal, setTanggal] = createSignal(props.expense?.tanggal || props.defaultDate || getTodayWIB());
  const [error, setError] = createSignal('');
  const [loading, setLoading] = createSignal(false);

  onMount(() => {
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading()) {
        props.onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  createEffect(() => {
    const cats = categories();
    if (!isEdit && !categoryId() && cats && cats.length > 0) {
      const saved = localStorage.getItem(LAST_CAT_KEY);
      if (saved && cats.some((c) => c.id === saved)) {
        setCategoryId(saved);
      }
    }
  });

  createEffect(() => {
    const pms = paymentMethods();
    if (!isEdit && !pmId() && pms && pms.length > 0) {
      const saved = localStorage.getItem(LAST_PM_KEY);
      if (saved && pms.some((p) => p.id === saved)) {
        setPmId(saved);
      } else {
        setPmId(pms[0].id);
      }
    }
  });

  const addAmountPreset = (delta: number) => {
    const cur = parseInt(jumlah() || '0', 10) || 0;
    setJumlah(String(cur + delta));
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError('');
    const amt = belumPasti() ? 0 : parseInt(jumlah() || '', 10);
    if (!belumPasti() && (isNaN(amt) || amt <= 0)) {
      setError('Masukkan nominal > 0 atau centang "Nominal belum pasti"');
      return;
    }
    if (!pmId()) {
      setError('Pilih metode pembayaran terlebih dahulu');
      return;
    }
    setLoading(true);
    try {
      const data: any = {
        category_id: categoryId(),
        payment_method_id: pmId(),
        deskripsi: deskripsi(),
        jumlah: amt,
        tanggal: tanggal(),
      };
      if (isEdit) {
        await updateExpense(props.expense!.id, data);
      } else {
        await createExpense(props.tripId, data);
        try {
          localStorage.setItem(LAST_CAT_KEY, categoryId());
          localStorage.setItem(LAST_PM_KEY, pmId());
        } catch {
          // ignore storage errors
        }
      }
      props.onSaved();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
      onClick={(e) => { if (e.target === e.currentTarget && !loading()) props.onClose(); }}
    >
      <div class="modal-content">
        <div class="modal-handle" />
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
          <h3 id="expense-modal-title" class="modal-title" style="margin: 0;">
            {isEdit ? 'Edit Pengeluaran' : 'Catat Pengeluaran Baru'}
          </h3>
          <button
            type="button"
            class="btn-icon-subtle"
            onClick={props.onClose}
            aria-label="Tutup"
          >
            <XIcon size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} class="modal-form-body">
          <div class="form-group">
            <label>Kategori</label>
            <select
              class="form-control"
              value={categoryId()}
              onInput={(e) => setCategoryId(e.currentTarget.value)}
              disabled={categories.loading}
              required
            >
              <option value="">
                {categories.loading ? 'Memuat kategori...' : categories.error ? 'Gagal memuat kategori' : 'Pilih kategori...'}
              </option>
              <For each={categories() || []}>
                {(cat) => <option value={cat.id}>{cat.nama}</option>}
              </For>
            </select>
          </div>

          <div class="form-group">
            <label>Metode Pembayaran</label>
            <Show
              when={!paymentMethods.loading && (paymentMethods()?.length || 0) > 0 && (paymentMethods()?.length || 0) <= 6}
              fallback={
                <select
                  class="form-control"
                  value={pmId()}
                  onInput={(e) => setPmId(e.currentTarget.value)}
                  disabled={paymentMethods.loading}
                  required
                >
                  <option value="">
                    {paymentMethods.loading ? 'Memuat metode...' : paymentMethods.error ? 'Gagal memuat metode' : 'Pilih metode...'}
                  </option>
                  <For each={paymentMethods() || []}>
                    {(pm) => <option value={pm.id}>{pm.nama}</option>}
                  </For>
                </select>
              }
            >
              <div style="display: flex; flex-wrap: wrap; gap: 0.375rem;" role="radiogroup" aria-label="Metode Pembayaran">
                <For each={paymentMethods() || []}>
                  {(pm) => (
                    <button
                      type="button"
                      class={`quick-chip ${pmId() === pm.id ? 'active' : ''}`}
                      aria-pressed={pmId() === pm.id}
                      onClick={() => setPmId(pm.id)}
                    >
                      {pm.nama}
                    </button>
                  )}
                </For>
              </div>
            </Show>
          </div>

          <div class="form-group">
            <label>Deskripsi (Opsional)</label>
            <input
              class="form-control"
              value={deskripsi()}
              onInput={(e) => setDeskripsi(e.currentTarget.value)}
              placeholder="Contoh: Tiket Kereta / Makan Malam"
            />
          </div>

          <div class="form-group">
            <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 0.375rem;">
              <label style="margin-bottom: 0;">Jumlah Nominal</label>
              <label style="display: inline-flex; align-items: center; gap: 0.375rem; font-size: var(--text-sm); color: var(--text-muted); font-weight: 500; margin: 0; cursor: pointer;">
                <input
                  type="checkbox"
                  checked={belumPasti()}
                  onChange={(e) => {
                    const checked = e.currentTarget.checked;
                    setBelumPasti(checked);
                    if (checked) setJumlah('0');
                    else if (jumlah() === '0') setJumlah('');
                  }}
                />
                Nominal belum pasti (Rp 0)
              </label>
            </div>
            <CurrencyInput
              large
              allowEmpty
              value={belumPasti() ? '0' : jumlah()}
              onInput={(v) => {
                if (belumPasti() && v && v !== '0') setBelumPasti(false);
                setJumlah(v);
              }}
              placeholder="0"
            />
            <div class="quick-preset-row" aria-label="Tambah cepat nominal">
              <button type="button" class="quick-preset-chip" onClick={() => { setBelumPasti(false); addAmountPreset(10000); }}>+10rb</button>
              <button type="button" class="quick-preset-chip" onClick={() => { setBelumPasti(false); addAmountPreset(25000); }}>+25rb</button>
              <button type="button" class="quick-preset-chip" onClick={() => { setBelumPasti(false); addAmountPreset(50000); }}>+50rb</button>
              <button type="button" class="quick-preset-chip" onClick={() => { setBelumPasti(false); addAmountPreset(100000); }}>+100rb</button>
              <Show when={(parseInt(jumlah() || '0', 10) || 0) > 0}>
                <button type="button" class="quick-preset-chip" onClick={() => setJumlah('')}>Reset</button>
              </Show>
            </div>
          </div>

          <div class="form-group">
            <label>Tanggal Transaksi</label>
            <input
              class="form-control"
              type="date"
              value={tanggal()}
              onInput={(e) => setTanggal(e.currentTarget.value)}
              required
            />
          </div>

          {error() && <p class="text-rose" style="margin-bottom: 1rem; font-size: 0.8125rem;">{error()}</p>}

          <div class="form-actions modal-form-actions">
            <button type="button" class="btn btn-outline" onClick={props.onClose}>Batal</button>
            <button type="submit" class="btn btn-primary" disabled={loading()}>
              {loading() ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ExpenseForm;
