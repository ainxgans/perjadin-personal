import { Component, createSignal, Show, For } from 'solid-js';
import { Portal } from 'solid-js/web';
import { parseMonitaText, type MonitaParseResult } from '../api';
import { XIcon, CheckIcon } from './Icons';
import { formatRp } from '../store/privacy';

const MonitaPasteModal: Component<{
  open: boolean;
  onClose: () => void;
  onApply: (res: MonitaParseResult) => void;
}> = (props) => {
  const [rawText, setRawText] = createSignal('');
  const [parsing, setParsing] = createSignal(false);
  const [error, setError] = createSignal('');
  const [preview, setPreview] = createSignal<MonitaParseResult | null>(null);

  const handleAnalyze = async () => {
    const text = rawText().trim();
    if (!text) return;
    setParsing(true);
    setError('');
    try {
      const res = await parseMonitaText(text);
      if (res.components.length === 0 && !res.nomor_st && !res.nama) {
        setError('Teks tidak dikenali sebagai rekap Monita. Pastikan menyalin baris tabel dari Monita.');
        setPreview(null);
      } else {
        setPreview(res);
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal membaca teks Monita');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirm = () => {
    const p = preview();
    if (!p) return;
    props.onApply(p);
    setRawText('');
    setPreview(null);
    setError('');
  };

  return (
    <Show when={props.open}>
      <Portal>
        <div
          class="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="monita-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !parsing()) props.onClose();
          }}
        >
          <div class="modal-content" style="max-width: 560px;">
            <div class="modal-handle" />
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
              <h3 id="monita-modal-title" class="modal-title" style="margin: 0;">
                Tempel Rekap Monita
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

            <p style="font-size: var(--text-sm); color: var(--text-secondary); margin-bottom: 0.75rem;">
              Salin tabel detail perjalanan dari aplikasi Monita kantor lalu tempel di bawah. Komponen uang, nomor ST/SPD/SPB, dan status Koperasi akan terisi otomatis.
            </p>

            <textarea
              class="form-control monita-textarea"
              rows={6}
              placeholder="Tempel teks dari Monita di sini... (misal: Nomor Surat Tugas ... Uang Harian & Rapat ...)"
              value={rawText()}
              onInput={(e) => {
                setRawText(e.currentTarget.value);
                setPreview(null);
                setError('');
              }}
            />

            <Show when={error()}>
              <p class="text-rose" style="font-size: var(--text-sm); margin-top: 0.5rem;">
                {error()}
              </p>
            </Show>

            <Show when={preview()}>
              {(p) => (
                <div class="monita-preview-box">
                  <div class="monita-preview-header">
                    <span style="font-weight: 700; color: var(--text-primary);">Hasil Deteksi</span>
                    <span class="badge badge-subtle">
                      {p().jenis_dinas === 'fullboard' ? 'Fullboard / Rapat' : p().jenis_dinas === 'dalam_kota' ? 'Dalam Kota' : 'Biasa'}
                    </span>
                  </div>
                  <Show when={p().nomor_st || p().nomor_spb}>
                    <div style="font-size: var(--text-sm); color: var(--text-secondary); margin-bottom: 0.5rem;">
                      {p().nomor_st ? `ST: ${p().nomor_st}` : ''}
                      {p().nomor_st && p().nomor_spb ? ' · ' : ''}
                      {p().nomor_spb ? `SPB/SPM: ${p().nomor_spb}` : ''}
                    </div>
                  </Show>
                  <div class="component-list" style="margin-bottom: 0.5rem;">
                    <For each={p().components}>
                      {(c) => (
                        <div class="component-row" style="padding: 0.375rem 0;">
                          <div style="min-width: 0; flex: 1;">
                            <div style="font-size: var(--text-sm); font-weight: 600; color: var(--text-primary);">
                              {c.label}
                            </div>
                          </div>
                          <div style="display: flex; align-items: center; gap: 0.5rem;">
                            <span class={`payout-pill ${c.payout_target === 'koperasi' ? 'koperasi' : 'rekening'}`}>
                              {c.payout_target === 'koperasi' ? 'Koperasi' : 'Rekening'}
                            </span>
                            <span class="amount" style="font-size: var(--text-sm); font-weight: 700;">
                              {formatRp(c.total_amount)}
                            </span>
                          </div>
                        </div>
                      )}
                    </For>
                  </div>
                  <div style="display: flex; justify-content: space-between; font-size: var(--text-sm); padding-top: 0.5rem; border-top: 1px solid var(--border-subtle);">
                    <span style="color: var(--text-muted);">Total SPB: <strong class="amount">{formatRp(p().total_spb)}</strong></span>
                    <span style="color: var(--emerald); font-weight: 700;">
                      Masuk Rekening: <span class="amount">{formatRp(p().estimasi_masuk_rekening)}</span>
                    </span>
                  </div>
                </div>
              )}
            </Show>

            <div class="modal-form-actions" style="margin-top: 1rem;">
              <button type="button" class="btn btn-outline" onClick={props.onClose}>
                Batal
              </button>
              <Show
                when={preview()}
                fallback={
                  <button
                    type="button"
                    class="btn btn-primary"
                    disabled={parsing() || !rawText().trim()}
                    onClick={handleAnalyze}
                  >
                    {parsing() ? 'Membaca...' : 'Analisis Teks'}
                  </button>
                }
              >
                <button type="button" class="btn btn-primary" onClick={handleConfirm}>
                  <CheckIcon size={14} /> Terapkan Data
                </button>
              </Show>
            </div>
          </div>
        </div>
      </Portal>
    </Show>
  );
};

export default MonitaPasteModal;
