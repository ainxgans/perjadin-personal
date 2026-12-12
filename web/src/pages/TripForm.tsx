import { Component, createSignal, createResource, createEffect, createMemo, onMount, onCleanup, Show, For } from 'solid-js';
import { useNavigate, useParams } from '@solidjs/router';
import {
  createTrip,
  updateTrip,
  getTrip,
  getSBMRates,
  parseDocument,
  estimateTripBudget,
  getTripComponents,
  updateTripComponents,
  type JenisDinas,
  type TripComponent,
  type MonitaParseResult,
} from '../api';
import { ArrowLeftIcon, UploadIcon, FileTextIcon, TrashIcon, CheckIcon, ChevronDownIcon, PlusIcon, CopyIcon } from '../components/Icons';
import CreatableSelect from '../components/CreatableSelect';
import CurrencyInput from '../components/CurrencyInput';
import MonitaPasteModal from '../components/MonitaPasteModal';
import { formatRp } from '../store/privacy';

const JENIS_DINAS_OPTIONS: { value: JenisDinas; label: string; hint: string }[] = [
  { value: 'biasa', label: 'Biasa', hint: 'Uang harian penuh setiap hari' },
  { value: 'fullboard', label: 'Fullboard / Rapat', hint: '1 hr penuh + (N-1) hr rapat' },
  { value: 'dalam_kota', label: 'Dalam Kota', hint: 'Tanpa hotel & tiket luar kota' },
];

const TripForm: Component = () => {
  const params = useParams();
  const navigate = useNavigate();
  const isEdit = !!params.id;

  const [sbmRates] = createResource(() => getSBMRates());

  const [nama, setNama] = createSignal('');
  const [tujuan, setTujuan] = createSignal('');
  const [lokasiAcara, setLokasiAcara] = createSignal('');
  const [mulai, setMulai] = createSignal('');
  const [selesai, setSelesai] = createSignal('');
  const [jenisDinas, setJenisDinas] = createSignal<JenisDinas>('biasa');

  // Components & auto-estimation
  const [components, setComponents] = createSignal<TripComponent[]>([]);
  const [componentsLocked, setComponentsLocked] = createSignal(false);
  const [estimateSource, setEstimateSource] = createSignal('');
  const [estimating, setEstimating] = createSignal(false);
  const [showComponentsAccordion, setShowComponentsAccordion] = createSignal(false);
  const [showMonitaModal, setShowMonitaModal] = createSignal(false);

  // Admin & Docs metadata
  const [nomorST, setNomorST] = createSignal('');
  const [nomorSPD, setNomorSPD] = createSignal('');
  const [nomorSPB, setNomorSPB] = createSignal('');
  const [kodeAkun, setKodeAkun] = createSignal('');
  const [linkMonita, setLinkMonita] = createSignal('');
  const [dokumenUrl, setDokumenUrl] = createSignal<string | null>(null);
  const [dokumenNama, setDokumenNama] = createSignal<string | null>(null);
  const [catatan, setCatatan] = createSignal('');
  const [showAdminSection, setShowAdminSection] = createSignal(false);

  // Payout & Status
  const [uangDinas, setUangDinas] = createSignal('');
  const [status, setStatus] = createSignal('berlangsung');
  const [settlementNote, setSettlementNote] = createSignal('');
  const [dibayar, setDibayar] = createSignal('');
  const [showPayoutSection, setShowPayoutSection] = createSignal(isEdit);

  // Upload & form states
  const [parseLoading, setParseLoading] = createSignal(false);
  const [isDragOver, setIsDragOver] = createSignal(false);
  const [parseSuccessMsg, setParseSuccessMsg] = createSignal('');
  const [error, setError] = createSignal('');
  const [loading, setLoading] = createSignal(false);
  const [initialLoading, setInitialLoading] = createSignal(isEdit);

  const tripDays = () => {
    if (!mulai() || !selesai()) return 0;
    const m = new Date(mulai()).getTime();
    const s = new Date(selesai()).getTime();
    if (isNaN(m) || isNaN(s) || s < m) return 0;
    return Math.round((s - m) / (1000 * 60 * 60 * 24)) + 1;
  };

  const estimasiMasukRekening = createMemo(() =>
    components()
      .filter((c) => c.payout_target === 'rekening_saya')
      .reduce((sum, c) => sum + (c.total_amount || 0), 0)
  );

  const totalSPB = createMemo(() =>
    components().reduce((sum, c) => sum + (c.total_amount || 0), 0)
  );

  // Live debounced auto-estimator when tujuan, days, or jenisDinas changes
  let estimateTimer: ReturnType<typeof setTimeout> | undefined;
  createEffect(() => {
    const dest = tujuan().trim();
    const days = tripDays();
    const jd = jenisDinas();
    const locked = componentsLocked();
    const loadingInit = initialLoading();

    if (estimateTimer) clearTimeout(estimateTimer);
    if (loadingInit || locked || !dest || days <= 0) return;

    estimateTimer = setTimeout(async () => {
      setEstimating(true);
      try {
        const res = await estimateTripBudget(dest, days, jd);
        if (!componentsLocked()) {
          setComponents(res.components || []);
          setEstimateSource(res.source_summary || '');
        }
      } catch {
        // ignore transient estimate errors
      } finally {
        setEstimating(false);
      }
    }, 250);
  });

  onCleanup(() => {
    if (estimateTimer) clearTimeout(estimateTimer);
  });

  const handleApplyMonita = (res: MonitaParseResult) => {
    if (res.nama && !nama()) setNama(res.nama);
    if (res.tujuan) setTujuan(res.tujuan);
    if (res.lokasi_acara) setLokasiAcara(res.lokasi_acara);
    if (res.tanggal_mulai) setMulai(res.tanggal_mulai);
    if (res.tanggal_selesai) setSelesai(res.tanggal_selesai);
    if (res.jenis_dinas) setJenisDinas(res.jenis_dinas);
    if (res.nomor_st) setNomorST(res.nomor_st);
    if (res.nomor_spd) setNomorSPD(res.nomor_spd);
    if (res.nomor_spb) setNomorSPB(res.nomor_spb);
    if (res.kode_akun) setKodeAkun(res.kode_akun);
    if (res.components && res.components.length > 0) {
      setComponents(res.components);
      setComponentsLocked(true);
      setEstimateSource('Rekap Monita');
      setShowComponentsAccordion(true);
    }
    if (res.nomor_st || res.nomor_spd || res.nomor_spb) {
      setShowAdminSection(true);
    }
    setShowMonitaModal(false);
    setParseSuccessMsg('Rekap Monita berhasil diterapkan');
  };

  const handleFileUpload = async (file: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Hanya file PDF yang didukung');
      return;
    }
    setParseLoading(true);
    setError('');
    setParseSuccessMsg('');
    try {
      const res = await parseDocument(file);
      if (res.nama) setNama(res.nama);
      if (res.tujuan) setTujuan(res.tujuan);
      if (res.lokasi_raw) setLokasiAcara(res.lokasi_raw);
      if (res.tanggal_mulai) setMulai(res.tanggal_mulai);
      if (res.tanggal_selesai) setSelesai(res.tanggal_selesai);
      if (res.jenis_dinas) setJenisDinas(res.jenis_dinas);
      if (res.nomor_surat && !nomorST()) setNomorST(res.nomor_surat);
      if (res.catatan) {
        setCatatan((prev) => (prev ? prev + '\n' + res.catatan : res.catatan));
      }
      if (res.dokumen_url) setDokumenUrl(res.dokumen_url);
      if (res.dokumen_nama) setDokumenNama(res.dokumen_nama);

      setParseSuccessMsg(
        `Berhasil membaca ${res.doc_type === 'surat_tugas' ? 'Surat Tugas' : 'Undangan'}: ${res.nomor_surat || file.name}`
      );
    } catch (err: any) {
      setError('Gagal membaca dokumen PDF: ' + err.message);
    } finally {
      setParseLoading(false);
    }
  };

  onMount(async () => {
    if (isEdit) {
      try {
        const [t, comps] = await Promise.all([getTrip(params.id!), getTripComponents(params.id!)]);
        setNama(t.nama);
        setTujuan(t.tujuan);
        if (t.lokasi_acara) setLokasiAcara(t.lokasi_acara);
        setMulai(t.tanggal_mulai);
        setSelesai(t.tanggal_selesai);
        if (t.jenis_dinas) setJenisDinas(t.jenis_dinas);
        if (t.nomor_st) setNomorST(t.nomor_st);
        if (t.nomor_spd) setNomorSPD(t.nomor_spd);
        if (t.nomor_spb) setNomorSPB(t.nomor_spb);
        if (t.kode_akun) setKodeAkun(t.kode_akun);
        if (t.dokumen_url) setDokumenUrl(t.dokumen_url);
        if (t.dokumen_nama) setDokumenNama(t.dokumen_nama);
        if (t.link_monita) setLinkMonita(t.link_monita);
        if (t.catatan) setCatatan(t.catatan);
        if (t.uang_dinas != null) setUangDinas(String(t.uang_dinas));
        if (t.tanggal_dibayar) setDibayar(t.tanggal_dibayar);
        if (t.status) setStatus(t.status);
        if (t.settlement_note) setSettlementNote(t.settlement_note);

        if (comps && comps.length > 0) {
          setComponents(comps);
          setComponentsLocked(true);
          setEstimateSource('Tersimpan');
        } else if (t.nominal_monita != null && t.nominal_monita > 0) {
          setComponents([
            {
              component_type: 'uang_harian',
              label: 'Estimasi Cair',
              qty: 1,
              unit_amount: t.nominal_monita,
              total_amount: t.nominal_monita,
              payout_target: 'rekening_saya',
              source: 'manual',
            },
          ]);
          setComponentsLocked(true);
        }

        if (t.nomor_st || t.nomor_spd || t.nomor_spb || t.link_monita || t.catatan) {
          setShowAdminSection(true);
        }
        if (t.uang_dinas != null || t.tanggal_dibayar || t.settlement_note) {
          setShowPayoutSection(true);
        }
      } catch (err: any) {
        setError(err?.message || 'Gagal memuat data perjalanan');
      } finally {
        setInitialLoading(false);
      }
      return;
    }

    if (!('caches' in window)) return;
    try {
      const cache = await caches.open('perjadin-share-target');
      const res = await cache.match('/_shared_pdf');
      if (!res) return;

      const blob = await res.blob();
      const rawName = res.headers.get('X-Shared-Filename');
      const decodedName = rawName ? decodeURIComponent(rawName) : 'dokumen.pdf';
      const filename = decodedName.toLowerCase().endsWith('.pdf') ? decodedName : `${decodedName}.pdf`;

      await cache.delete('/_shared_pdf');
      if (window.location.search.includes('shared=1')) {
        navigate('/trips/new', { replace: true });
      }

      const sharedFile = new File([blob], filename, { type: 'application/pdf' });
      await handleFileUpload(sharedFile);
    } catch {
      // Ignore cache access errors
    }
  });

  const updateComponentAt = (idx: number, patch: Partial<TripComponent>) => {
    setComponentsLocked(true);
    setComponents((prev) =>
      prev.map((c, i) => {
        if (i !== idx) return c;
        const next = { ...c, ...patch, source: patch.source || 'manual' };
        if (patch.total_amount !== undefined) {
          next.unit_amount = next.qty > 0 ? Math.round(patch.total_amount / next.qty) : patch.total_amount;
        }
        return next;
      })
    );
  };

  const addEmptyComponent = () => {
    setComponentsLocked(true);
    setComponents((prev) => [
      ...prev,
      {
        component_type: 'lainnya',
        label: 'Komponen Tambahan',
        qty: 1,
        unit_amount: 0,
        total_amount: 0,
        payout_target: 'rekening_saya',
        source: 'manual',
      },
    ]);
    setShowComponentsAccordion(true);
  };

  const removeComponentAt = (idx: number) => {
    setComponentsLocked(true);
    setComponents((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleResetEstimate = () => {
    setComponentsLocked(false);
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError('');
    if (selesai() < mulai()) {
      setError('Tanggal selesai harus >= tanggal mulai');
      return;
    }
    setLoading(true);
    try {
      let normalizedLink = linkMonita().trim();
      if (normalizedLink && !/^https?:\/\//i.test(normalizedLink)) {
        normalizedLink = 'https://' + normalizedLink;
      }

      const estRek = estimasiMasukRekening();
      const taksiSum = components()
        .filter((c) => c.component_type === 'taksi_riil')
        .reduce((s, c) => s + (c.total_amount || 0), 0);

      const data: any = {
        nama: nama(),
        tujuan: tujuan(),
        lokasi_acara: lokasiAcara(),
        tanggal_mulai: mulai(),
        tanggal_selesai: selesai(),
        jenis_dinas: jenisDinas(),
        nomor_st: nomorST(),
        nomor_spd: nomorSPD(),
        nomor_spb: nomorSPB(),
        kode_akun: kodeAkun(),
        link_monita: normalizedLink,
        catatan: catatan(),
        settlement_note: settlementNote(),
        uang_dinas: uangDinas() ? parseInt(uangDinas(), 10) : null,
        nominal_monita: components().length > 0 ? estRek : null,
        estimasi_transport: taksiSum > 0 ? taksiSum : null,
        tanggal_dibayar: dibayar() ? dibayar() : null,
      };

      if (dokumenUrl()) {
        data.dokumen_url = dokumenUrl();
        data.dokumen_nama = dokumenNama();
      } else if (isEdit) {
        data.dokumen_url = null;
        data.dokumen_nama = null;
      }

      if (isEdit) {
        data.status = status();
        await updateTrip(params.id!, data);
        await updateTripComponents(params.id!, {
          components: components(),
          jenis_dinas: jenisDinas(),
          nomor_st: nomorST(),
          nomor_spd: nomorSPD(),
          nomor_spb: nomorSPB(),
          kode_akun: kodeAkun(),
        });
        navigate(`/trips/${params.id}`);
      } else {
        data.components = components();
        const trip = await createTrip(data);
        navigate(`/trips/${trip.id}`);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="page">
      <div style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1.25rem;">
        <button
          type="button"
          class="btn-icon-subtle"
          onClick={() => navigate(-1)}
          aria-label="Kembali"
        >
          <ArrowLeftIcon size={16} />
        </button>
        <h1 style="font-size: 1.125rem; font-weight: 800; color: var(--text-primary); margin: 0;">
          {isEdit ? 'Edit Perjalanan' : 'Buat Perjalanan Baru'}
        </h1>
      </div>

      <div class="doppel-card">
        <div class="doppel-inner">
          <Show
            when={!initialLoading()}
            fallback={
              <div style="display: flex; flex-direction: column; gap: 1rem;">
                <div class="skeleton" style="height: 68px; width: 100%;" />
                <div class="skeleton" style="height: 44px; width: 100%;" />
                <div class="skeleton" style="height: 44px; width: 100%;" />
                <div class="skeleton" style="height: 44px; width: 100%;" />
              </div>
            }
          >
            <form onSubmit={handleSubmit}>
              {/* Import PDF Surat Tugas / Undangan + Paste Monita */}
              <div style="margin-bottom: 1.25rem;">
                <input
                  id="doc-upload-input"
                  type="file"
                  accept=".pdf,application/pdf"
                  style="display: none;"
                  onChange={(e) => {
                    const f = e.currentTarget.files?.[0];
                    if (f) handleFileUpload(f);
                    e.currentTarget.value = '';
                  }}
                />

                <Show
                  when={dokumenUrl()}
                  fallback={
                    <div
                      id="dropzone-doc"
                      role="button"
                      tabIndex={0}
                      class={`pdf-dropzone ${isDragOver() ? 'drag-over' : ''} ${parseLoading() ? 'loading' : ''}`}
                      onClick={() => !parseLoading() && document.getElementById('doc-upload-input')?.click()}
                      onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && !parseLoading()) {
                          e.preventDefault();
                          document.getElementById('doc-upload-input')?.click();
                        }
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!parseLoading()) setIsDragOver(true);
                      }}
                      onDragLeave={() => setIsDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragOver(false);
                        if (parseLoading()) return;
                        const file = e.dataTransfer?.files?.[0];
                        if (file) handleFileUpload(file);
                      }}
                    >
                      <Show
                        when={parseLoading()}
                        fallback={
                          <div class="pdf-dropzone-inner">
                            <div class="pdf-dropzone-title">
                              <UploadIcon size={16} />
                              <span>Import Surat Tugas / Undangan (PDF)</span>
                            </div>
                            <div class="pdf-dropzone-sub">
                              Klik atau seret PDF untuk isi agenda, lokasi, jenis dinas &amp; tanggal otomatis
                            </div>
                          </div>
                        }
                      >
                        <div class="pdf-dropzone-title">
                          Sedang membaca dan menganalisis naskah dinas...
                        </div>
                      </Show>
                    </div>
                  }
                >
                  <div class="pdf-attached-box">
                    <div class="pdf-attached-info">
                      <FileTextIcon size={16} class="text-sky" />
                      <div class="pdf-attached-name">
                        {dokumenNama() || 'Dokumen Terlampir (PDF)'}
                      </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 0.375rem; flex-shrink: 0;">
                      <button
                        type="button"
                        class="btn btn-sm btn-ghost"
                        style="font-size: var(--text-sm); padding: 0.25rem 0.5rem;"
                        onClick={() => document.getElementById('doc-upload-input')?.click()}
                      >
                        Ganti
                      </button>
                      <button
                        type="button"
                        class="btn-icon-subtle"
                        style="color: var(--rose);"
                        onClick={() => {
                          setDokumenUrl(null);
                          setDokumenNama(null);
                          setParseSuccessMsg('');
                        }}
                        aria-label="Hapus Dokumen"
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  </div>
                </Show>

                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 0.625rem; gap: 0.5rem; flex-wrap: wrap;">
                  <button
                    type="button"
                    class="btn btn-sm btn-outline"
                    onClick={() => setShowMonitaModal(true)}
                  >
                    <CopyIcon size={14} />
                    <span>Tempel Rekap Monita</span>
                  </button>
                  <Show when={parseSuccessMsg()}>
                    <div style="font-size: var(--text-sm); color: var(--emerald); display: flex; align-items: center; gap: 0.375rem;">
                      <CheckIcon size={14} />
                      <span>{parseSuccessMsg()}</span>
                    </div>
                  </Show>
                </div>
              </div>

              <div class="form-group">
                <label for="nama">Nama Perjalanan</label>
                <input
                  id="nama"
                  class="form-control"
                  value={nama()}
                  onInput={(e) => setNama(e.currentTarget.value)}
                  placeholder="Contoh: Raker Yogyakarta Q1"
                  required
                />
              </div>

              <div class="form-group">
                <label for="tujuan">Kota / Wilayah Tujuan</label>
                <CreatableSelect
                  value={tujuan()}
                  options={sbmRates() || []}
                  placeholder="Pilih atau cari kota / provinsi..."
                  onChange={(val) => setTujuan(val)}
                  required
                />
              </div>

              <div class="form-group">
                <label for="lokasi-acara">Lokasi Acara / Hotel (Opsional)</label>
                <input
                  id="lokasi-acara"
                  class="form-control"
                  value={lokasiAcara()}
                  onInput={(e) => setLokasiAcara(e.currentTarget.value)}
                  placeholder="Contoh: GRAMM Hotel Jl. Laksda Adisucipto No. 82, Sleman"
                />
              </div>

              <div class="form-grid-2">
                <div class="form-group">
                  <label for="mulai">Tanggal Mulai</label>
                  <input
                    id="mulai"
                    type="date"
                    class="form-control"
                    value={mulai()}
                    onInput={(e) => setMulai(e.currentTarget.value)}
                    required
                  />
                </div>

                <div class="form-group">
                  <label for="selesai">Tanggal Selesai</label>
                  <input
                    id="selesai"
                    type="date"
                    class="form-control"
                    value={selesai()}
                    onInput={(e) => setSelesai(e.currentTarget.value)}
                    required
                  />
                </div>
              </div>

              {/* Jenis Dinas Chips */}
              <div class="form-group">
                <label>Jenis Dinas</label>
                <div class="jenis-chip-group" role="radiogroup" aria-label="Jenis Dinas">
                  <For each={JENIS_DINAS_OPTIONS}>
                    {(opt) => (
                      <button
                        type="button"
                        class={`jenis-chip ${jenisDinas() === opt.value ? 'active' : ''}`}
                        aria-pressed={jenisDinas() === opt.value}
                        onClick={() => setJenisDinas(opt.value)}
                      >
                        <span class="jenis-chip-title">{opt.label}</span>
                        <span class="jenis-chip-hint">{opt.hint}</span>
                      </button>
                    )}
                  </For>
                </div>
              </div>

              {/* Seamless Auto-Estimator Summary + Collapsible Breakdown */}
              <Show when={tujuan().trim() && tripDays() > 0}>
                <div class="sbm-calculator-box">
                  <div class="sbm-calculator-header">
                    <div>
                      <div style="font-size: var(--text-sm); color: var(--text-muted);">
                        Estimasi Masuk Rekening ({tripDays()} hari)
                      </div>
                      <div class="amount text-sky" style="font-size: 1.25rem; font-weight: 800;">
                        {estimating() ? 'Menghitung...' : formatRp(estimasiMasukRekening())}
                      </div>
                    </div>
                    <div style="text-align: right;">
                      <Show when={estimateSource()}>
                        <span class="badge badge-subtle" style="font-size: 0.75rem;">
                          {estimateSource()}
                        </span>
                      </Show>
                      <Show when={totalSPB() > estimasiMasukRekening()}>
                        <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 0.25rem;">
                          Total SPB: <strong class="amount">{formatRp(totalSPB())}</strong>
                        </div>
                      </Show>
                    </div>
                  </div>

                  <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 0.5rem; border-top: 1px solid var(--border-subtle); gap: 0.5rem; flex-wrap: wrap;">
                    <button
                      type="button"
                      class="btn btn-sm btn-ghost"
                      style="padding: 0.25rem 0.5rem; font-size: var(--text-sm);"
                      onClick={() => setShowComponentsAccordion((v) => !v)}
                    >
                      <span>{showComponentsAccordion() ? 'Sembunyikan rincian' : `Lihat / ubah rincian (${components().length})`}</span>
                      <ChevronDownIcon
                        size={14}
                        style={showComponentsAccordion() ? 'transform: rotate(180deg); transition: transform 150ms ease;' : 'transition: transform 150ms ease;'}
                      />
                    </button>
                    <Show when={componentsLocked()}>
                      <button
                        type="button"
                        class="btn btn-sm btn-outline"
                        style="min-height: 28px; padding: 0.125rem 0.5rem; font-size: 0.75rem;"
                        onClick={handleResetEstimate}
                      >
                        Hitung ulang otomatis
                      </button>
                    </Show>
                  </div>

                  <Show when={showComponentsAccordion()}>
                    <div class="component-list" style="margin-top: 0.75rem;">
                      <For each={components()}>
                        {(comp, idx) => (
                          <div class="component-edit-row">
                            <div style="display: flex; gap: 0.5rem; align-items: center; flex: 1; min-width: 180px;">
                              <input
                                class="form-control"
                                style="min-height: 36px; padding: 0.25rem 0.625rem; font-size: var(--text-sm);"
                                value={comp.label}
                                onInput={(e) => updateComponentAt(idx(), { label: e.currentTarget.value })}
                                placeholder="Nama komponen"
                              />
                            </div>
                            <div style="display: flex; gap: 0.375rem; align-items: center; flex-wrap: wrap;">
                              <CurrencyInput
                                compact
                                value={String(comp.total_amount || 0)}
                                onInput={(v) => updateComponentAt(idx(), { total_amount: parseInt(v || '0', 10) || 0 })}
                              />
                              <button
                                type="button"
                                class={`payout-pill ${comp.payout_target === 'koperasi' ? 'koperasi' : 'rekening'}`}
                                onClick={() =>
                                  updateComponentAt(idx(), {
                                    payout_target: comp.payout_target === 'koperasi' ? 'rekening_saya' : 'koperasi',
                                  })
                                }
                                title="Ketuk untuk ubah penerima dana"
                              >
                                {comp.payout_target === 'koperasi' ? 'Koperasi' : 'Masuk Rekening'}
                              </button>
                              <button
                                type="button"
                                class="btn-icon-subtle"
                                style="color: var(--rose);"
                                onClick={() => removeComponentAt(idx())}
                                aria-label="Hapus komponen"
                              >
                                <TrashIcon size={14} />
                              </button>
                            </div>
                          </div>
                        )}
                      </For>
                      <button
                        type="button"
                        class="btn btn-sm btn-outline"
                        style="align-self: flex-start; margin-top: 0.25rem;"
                        onClick={addEmptyComponent}
                      >
                        <PlusIcon size={13} /> Tambah Komponen
                      </button>
                    </div>
                  </Show>
                </div>
              </Show>

              {/* Info Administrasi & Dokumen */}
              <div class="collapsible-section">
                <button
                  type="button"
                  class="collapsible-trigger"
                  aria-expanded={showAdminSection()}
                  onClick={() => setShowAdminSection((v) => !v)}
                >
                  <span>Info Administrasi &amp; Catatan (Opsional)</span>
                  <ChevronDownIcon
                    size={16}
                    style={showAdminSection() ? 'transform: rotate(180deg); transition: transform 150ms ease;' : 'transition: transform 150ms ease;'}
                  />
                </button>
                <Show when={showAdminSection()}>
                  <div class="collapsible-body">
                    <div class="form-grid-2" style="margin-top: 0.75rem;">
                      <div class="form-group">
                        <label for="nomorST">Nomor Surat Tugas (ST)</label>
                        <input
                          id="nomorST"
                          class="form-control"
                          value={nomorST()}
                          onInput={(e) => setNomorST(e.currentTarget.value)}
                          placeholder="3585/ST/SBPH/2026"
                        />
                      </div>
                      <div class="form-group">
                        <label for="nomorSPB">Nomor SPB / SPP-SPM</label>
                        <input
                          id="nomorSPB"
                          class="form-control"
                          value={nomorSPB()}
                          onInput={(e) => setNomorSPB(e.currentTarget.value)}
                          placeholder="01394/PB/2026"
                        />
                      </div>
                    </div>

                    <div class="form-grid-2">
                      <div class="form-group">
                        <label for="nomorSPD">Nomor SPD</label>
                        <input
                          id="nomorSPD"
                          class="form-control"
                          value={nomorSPD()}
                          onInput={(e) => setNomorSPD(e.currentTarget.value)}
                          placeholder="004/SPD/PPK/..."
                        />
                      </div>
                      <div class="form-group">
                        <label for="linkMonita">Link Monita</label>
                        <input
                          id="linkMonita"
                          type="url"
                          class="form-control"
                          value={linkMonita()}
                          onInput={(e) => setLinkMonita(e.currentTarget.value)}
                          placeholder="https://monita.bphmigas.com/..."
                        />
                      </div>
                    </div>

                    <div class="form-group" style="margin-bottom: 0;">
                      <label for="catatan">Catatan Perjalanan (Rekan, Agenda, Kendaraan)</label>
                      <textarea
                        id="catatan"
                        class="form-control"
                        rows="3"
                        value={catatan()}
                        onInput={(e) => setCatatan(e.currentTarget.value)}
                        placeholder="Catatan tim, detail whoosh/taksi, atau agenda..."
                        style="resize: vertical;"
                      />
                    </div>
                  </div>
                </Show>
              </div>

              {/* Pencairan & Status */}
              <div class="collapsible-section">
                <button
                  type="button"
                  class="collapsible-trigger"
                  aria-expanded={showPayoutSection()}
                  onClick={() => setShowPayoutSection((v) => !v)}
                >
                  <span>Pencairan &amp; Status (Opsional)</span>
                  <ChevronDownIcon
                    size={16}
                    style={showPayoutSection() ? 'transform: rotate(180deg); transition: transform 150ms ease;' : 'transition: transform 150ms ease;'}
                  />
                </button>
                <Show when={showPayoutSection()}>
                  <div class="collapsible-body">
                    {isEdit && (
                      <div class="form-group" style="margin-top: 0.75rem;">
                        <label for="status">Status</label>
                        <select
                          id="status"
                          class="form-control"
                          value={status()}
                          onChange={(e) => setStatus(e.currentTarget.value)}
                        >
                          <option value="berlangsung">Berlangsung</option>
                          <option value="selesai">Urus Berkas</option>
                          <option value="diajukan">Menunggu Cair</option>
                          <option value="lunas">Lunas</option>
                        </select>
                      </div>
                    )}

                    <div class="form-group" style={isEdit ? undefined : 'margin-top: 0.75rem;'}>
                      <label for="uangDinas">Uang Cair ke Rekening (Opsional)</label>
                      <CurrencyInput
                        id="uangDinas"
                        allowEmpty
                        value={uangDinas()}
                        onInput={setUangDinas}
                        placeholder="0"
                      />
                      <p class="form-hint">Nominal final yang masuk rekening setelah potongan koperasi/hotel, sebelum dikurangi pengeluaran pribadi.</p>
                    </div>

                    <div class="form-group">
                      <label for="dibayar">Tanggal Cair (Opsional)</label>
                      <input
                        id="dibayar"
                        type="date"
                        class="form-control"
                        value={dibayar()}
                        onInput={(e) => setDibayar(e.currentTarget.value)}
                      />
                    </div>

                    <div class="form-group" style="margin-bottom: 0;">
                      <label for="settlementNote">Catatan Pencairan (Opsional)</label>
                      <textarea
                        id="settlementNote"
                        class="form-control"
                        rows="2"
                        value={settlementNote()}
                        onInput={(e) => setSettlementNote(e.currentTarget.value)}
                        placeholder="Catatan terkait klaim atau pencairan..."
                        style="resize: vertical;"
                      />
                    </div>
                  </div>
                </Show>
              </div>

              {error() && <p class="text-rose" style="margin-bottom: 1rem; font-size: 0.8125rem;">{error()}</p>}

              <div class="form-actions">
                <button type="button" class="btn btn-outline" onClick={() => navigate(-1)}>
                  Batal
                </button>
                <button type="submit" class="btn btn-primary" disabled={loading()}>
                  {loading() ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </Show>
        </div>
      </div>

      <MonitaPasteModal
        open={showMonitaModal()}
        onClose={() => setShowMonitaModal(false)}
        onApply={handleApplyMonita}
      />
    </div>
  );
};

export default TripForm;
