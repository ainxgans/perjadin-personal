import { Component, createSignal, createResource, onMount, Show } from 'solid-js';
import { useNavigate, useParams } from '@solidjs/router';
import { createTrip, updateTrip, getTrip, getSBMRates, parseDocument, type SBMRate } from '../api';
import { ArrowLeftIcon, UploadIcon, FileTextIcon, TrashIcon, CheckIcon, ChevronDownIcon } from '../components/Icons';
import CreatableSelect from '../components/CreatableSelect';
import CurrencyInput from '../components/CurrencyInput';
import { formatRp } from '../store/privacy';

const TripForm: Component = () => {
  const params = useParams();
  const navigate = useNavigate();
  const isEdit = !!params.id;

  const [sbmRates] = createResource(() => getSBMRates());

  const [nama, setNama] = createSignal('');
  const [tujuan, setTujuan] = createSignal('');
  const [lokasiAcara, setLokasiAcara] = createSignal('');
  const [selectedRate, setSelectedRate] = createSignal<SBMRate | undefined>();
  const [mulai, setMulai] = createSignal('');
  const [selesai, setSelesai] = createSignal('');
  const [uangDinas, setUangDinas] = createSignal('');
  const [nominalMonita, setNominalMonita] = createSignal('');
  const [estimasiTransport, setEstimasiTransport] = createSignal('');
  const [linkMonita, setLinkMonita] = createSignal('');
  const [dokumenUrl, setDokumenUrl] = createSignal<string | null>(null);
  const [dokumenNama, setDokumenNama] = createSignal<string | null>(null);
  const [parseLoading, setParseLoading] = createSignal(false);
  const [isDragOver, setIsDragOver] = createSignal(false);
  const [parseSuccessMsg, setParseSuccessMsg] = createSignal('');
  const [catatan, setCatatan] = createSignal('');
  const [status, setStatus] = createSignal('berlangsung');
  const [settlementNote, setSettlementNote] = createSignal('');
  const [dibayar, setDibayar] = createSignal('');
  const [error, setError] = createSignal('');
  const [loading, setLoading] = createSignal(false);
  const [initialLoading, setInitialLoading] = createSignal(isEdit);
  const [showPayoutSection, setShowPayoutSection] = createSignal(isEdit);

  const tripDays = () => {
    if (!mulai() || !selesai()) return 0;
    const m = new Date(mulai()).getTime();
    const s = new Date(selesai()).getTime();
    if (isNaN(m) || isNaN(s) || s < m) return 0;
    return Math.round((s - m) / (1000 * 60 * 60 * 24)) + 1;
  };

  const matchedRate = () => {
    if (selectedRate()) return selectedRate();
    const dest = tujuan().toLowerCase();
    if (!dest) return undefined;
    return sbmRates()?.find(
      (r) =>
        dest.includes(r.provinsi.toLowerCase()) ||
        (r.ibukota && dest.includes(r.ibukota.toLowerCase())) ||
        (r.kota && r.kota.some((k) => dest.includes(k.toLowerCase())))
    );
  };

  const estimatedUangHarian = () => {
    const r = matchedRate();
    const days = tripDays();
    if (!r || days <= 0) return null;
    return {
      rate: r,
      days,
      total: r.uang_harian * days,
    };
  };

  const transportVal = () => parseInt(estimasiTransport()) || 0;
  const totalPaguEstimasi = () => {
    const uh = estimatedUangHarian()?.total || 0;
    return uh + transportVal();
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
      if (res.tujuan) {
        setTujuan(res.tujuan);
        setSelectedRate(undefined);
        const rate = matchedRate();
        if (rate?.uang_transport && rate.uang_transport > 0 && !estimasiTransport()) {
          setEstimasiTransport(String(rate.uang_transport));
        }
      }
      if (res.lokasi_raw) setLokasiAcara(res.lokasi_raw);
      if (res.tanggal_mulai) setMulai(res.tanggal_mulai);
      if (res.tanggal_selesai) setSelesai(res.tanggal_selesai);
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
        const t = await getTrip(params.id!);
        setNama(t.nama);
        setTujuan(t.tujuan);
        if (t.lokasi_acara) setLokasiAcara(t.lokasi_acara);
        setMulai(t.tanggal_mulai);
        setSelesai(t.tanggal_selesai);
        if (t.uang_dinas != null) setUangDinas(String(t.uang_dinas));
        if (t.nominal_monita != null) setNominalMonita(String(t.nominal_monita));
        if (t.estimasi_transport != null) setEstimasiTransport(String(t.estimasi_transport));
        if (t.dokumen_url) setDokumenUrl(t.dokumen_url);
        if (t.dokumen_nama) setDokumenNama(t.dokumen_nama);
        if (t.link_monita) setLinkMonita(t.link_monita);
        if (t.catatan) setCatatan(t.catatan);
        if (t.tanggal_dibayar) setDibayar(t.tanggal_dibayar);
        if (t.status) setStatus(t.status);
        if (t.settlement_note) setSettlementNote(t.settlement_note);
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

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError('');
    if (selesai() < mulai()) {
      setError('Tanggal selesai harus >= tanggal mulai');
      return;
    }
    setLoading(true);
    try {
      const data: any = {
        nama: nama(),
        tujuan: tujuan(),
        lokasi_acara: lokasiAcara(),
        tanggal_mulai: mulai(),
        tanggal_selesai: selesai(),
      };
      if (uangDinas()) data.uang_dinas = parseInt(uangDinas());
      if (nominalMonita()) data.nominal_monita = parseInt(nominalMonita());
      if (estimasiTransport()) {
        data.estimasi_transport = parseInt(estimasiTransport());
      } else if (isEdit) {
        data.estimasi_transport = null;
      }
      if (dokumenUrl()) {
        data.dokumen_url = dokumenUrl();
        data.dokumen_nama = dokumenNama();
      } else if (isEdit) {
        data.dokumen_url = null;
        data.dokumen_nama = null;
      }
      let normalizedLink = linkMonita().trim();
      if (normalizedLink && !/^https?:\/\//i.test(normalizedLink)) {
        normalizedLink = 'https://' + normalizedLink;
      }
      data.link_monita = normalizedLink;
      data.catatan = catatan();
      data.settlement_note = settlementNote();
      if (isEdit) data.status = status();
      if (dibayar()) data.tanggal_dibayar = dibayar();

      if (isEdit) {
        await updateTrip(params.id!, data);
        navigate(`/trips/${params.id}`);
      } else {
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
              {/* Import PDF Surat Tugas / Undangan */}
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
                              <span>Import dari Surat Tugas / Undangan (PDF)</span>
                            </div>
                            <div class="pdf-dropzone-sub">
                              Klik atau seret file PDF untuk deteksi otomatis agenda, lokasi, dan tanggal dinas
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

                <Show when={parseSuccessMsg()}>
                  <div style="margin-top: 0.5rem; font-size: var(--text-sm); color: var(--emerald); display: flex; align-items: center; gap: 0.375rem;">
                    <CheckIcon size={14} />
                    <span>{parseSuccessMsg()}</span>
                  </div>
                </Show>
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
                onChange={(val, rate) => {
                  setTujuan(val);
                  setSelectedRate(rate);
                  if (rate?.uang_transport && rate.uang_transport > 0 && (!isEdit || !estimasiTransport())) {
                    setEstimasiTransport(String(rate.uang_transport));
                  }
                }}
                required
              />
            </div>

            <div class="form-group">
              <label for="lokasi-acara">Lokasi Acara / Alamat Spesifik (Opsional)</label>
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

            {/* Kalkulator Pagu Monita (Uang Harian + Transport) */}
            <Show
              when={estimatedUangHarian()}
              fallback={
                <div class="form-group">
                  <label for="estimasiTransport">Estimasi Transport (Taksi / Tiket, Opsional)</label>
                  <CurrencyInput
                    id="estimasiTransport"
                    allowEmpty
                    value={estimasiTransport()}
                    onInput={setEstimasiTransport}
                    placeholder="0"
                  />
                </div>
              }
            >
              {(est) => (
                <div class="sbm-calculator-box">
                  <div class="sbm-calculator-header">
                    <span class="sbm-calculator-title">Kalkulator Pagu Monita</span>
                    <span class="sbm-calculator-region">{est().rate.provinsi}</span>
                  </div>

                  <div class="sbm-calculator-row">
                    <span style="color: var(--text-secondary);">
                      Uang Harian ({est().days} hari × {formatRp(est().rate.uang_harian)})
                    </span>
                    <strong class="amount text-emerald">{formatRp(est().total)}</strong>
                  </div>

                  <div style="display: flex; flex-direction: column; gap: 0.375rem;">
                    <div class="sbm-transport-row">
                      <label for="calc-transport" style="font-size: var(--text-sm); color: var(--text-secondary); margin: 0; flex: 1;">
                        Uang Transport PP (per perjalanan)
                      </label>
                      <CurrencyInput
                        id="calc-transport"
                        allowEmpty
                        compact
                        value={estimasiTransport()}
                        onInput={setEstimasiTransport}
                        placeholder="0"
                      />
                    </div>
                    <Show
                      when={est().rate.uang_transport > 0}
                      fallback={
                        <span style="font-size: var(--text-sm); color: var(--text-muted);">
                          Tarif master transport belum diatur (bisa diisi manual).
                        </span>
                      }
                    >
                      <div style="display: flex; justify-content: space-between; align-items: center; font-size: var(--text-sm); color: var(--text-muted);">
                        <span>Master PP: {formatRp(est().rate.uang_transport)}</span>
                        <Show when={Number(estimasiTransport() || 0) !== est().rate.uang_transport}>
                          <button
                            type="button"
                            class="btn btn-sm btn-outline"
                            style="min-height: 28px; padding: 0.125rem 0.625rem;"
                            onClick={() => setEstimasiTransport(String(est().rate.uang_transport))}
                          >
                            Pakai tarif master
                          </button>
                        </Show>
                      </div>
                    </Show>
                  </div>

                  <div class="sbm-calculator-footer">
                    <div>
                      <div style="font-size: var(--text-sm); color: var(--text-muted);">Total Estimasi Monita</div>
                      <div class="amount text-sky" style="font-size: var(--text-heading); font-weight: 800;">
                        {formatRp(totalPaguEstimasi())}
                      </div>
                    </div>
                    <button
                      type="button"
                      class="btn btn-sm btn-primary"
                      onClick={() => setNominalMonita(String(totalPaguEstimasi()))}
                    >
                      Gunakan sebagai Estimasi Monita
                    </button>
                  </div>
                </div>
              )}
            </Show>

            <div class="form-group">
              <label for="nominalMonita">Estimasi Monita (Opsional)</label>
              <CurrencyInput
                id="nominalMonita"
                allowEmpty
                value={nominalMonita()}
                onInput={setNominalMonita}
                placeholder="0"
              />
              <p class="form-hint">Perkiraan pagu dari jumlah hari, uang harian, dan transport sebelum potongan.</p>
            </div>

            <div class="form-group">
              <label for="linkMonita">Link Monita (Opsional)</label>
              <input
                id="linkMonita"
                type="url"
                class="form-control"
                value={linkMonita()}
                onInput={(e) => setLinkMonita(e.currentTarget.value)}
                placeholder="https://monita.bphmigas.com/..."
              />
            </div>

            <div class="form-group">
              <label for="catatan">Catatan Perjalanan (Rekan, Agenda, Kendaraan, Opsional)</label>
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

            <div class="collapsible-section">
              <button
                type="button"
                class="collapsible-trigger"
                aria-expanded={showPayoutSection()}
                onClick={() => setShowPayoutSection((v) => !v)}
              >
                <span>Pencairan &amp; Pelunasan (Opsional)</span>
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
                        <option value="berlangsung">Berlangsung (by date)</option>
                        <option value="selesai">Proses · Urus Berkas (Belum TTD)</option>
                        <option value="diajukan">Proses · Pembayaran (Sudah TTD)</option>
                        <option value="lunas">Selesai</option>
                      </select>
                    </div>
                  )}

                  <div class="form-group" style={isEdit ? undefined : 'margin-top: 0.75rem;'}>
                    <label for="uangDinas">Uang Masuk Rekening (Opsional)</label>
                    <CurrencyInput
                      id="uangDinas"
                      allowEmpty
                      value={uangDinas()}
                      onInput={setUangDinas}
                      placeholder="0"
                    />
                    <p class="form-hint">Nominal yang cair ke rekening, biasanya sudah dipotong hotel atau tiket koperasi, tapi belum dikurangi pengeluaran pribadi.</p>
                  </div>

                  <div class="form-group">
                    <label for="dibayar">Tanggal Pencairan / Dibayar (Opsional)</label>
                    <input
                      id="dibayar"
                      type="date"
                      class="form-control"
                      value={dibayar()}
                      onInput={(e) => setDibayar(e.currentTarget.value)}
                    />
                  </div>

                  <div class="form-group" style="margin-bottom: 0;">
                    <label for="settlementNote">Catatan Pencairan / Klaim (Opsional)</label>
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
    </div>
  );
};

export default TripForm;
