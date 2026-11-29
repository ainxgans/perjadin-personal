import { Component, Show, onMount, onCleanup } from 'solid-js';
import { XIcon } from './Icons';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const ConfirmModal: Component<ConfirmModalProps> = (props) => {
  onMount(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && props.open && !props.loading) {
        props.onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => window.removeEventListener('keydown', onKeyDown));
  });

  return (
    <Show when={props.open}>
      <div
        class="modal-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && !props.loading) props.onCancel();
        }}
      >
        <div class="modal-content" style="max-width: 420px;">
          <div class="modal-handle" />
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
            <h3 id="confirm-modal-title" class="modal-title" style="margin: 0;">
              {props.title}
            </h3>
            <button
              type="button"
              class="btn-icon-subtle"
              onClick={props.onCancel}
              disabled={props.loading}
              aria-label="Tutup"
            >
              <XIcon size={18} />
            </button>
          </div>
          <p style="font-size: 0.9375rem; color: var(--text-secondary); line-height: 1.5; margin-bottom: 1.25rem;">
            {props.message}
          </p>
          <div class="form-actions" style="margin-top: 0;">
            <button
              type="button"
              class="btn btn-outline"
              onClick={props.onCancel}
              disabled={props.loading}
            >
              {props.cancelLabel || 'Batal'}
            </button>
            <button
              type="button"
              class={`btn ${props.danger ? 'btn-danger' : 'btn-primary'}`}
              onClick={props.onConfirm}
              disabled={props.loading}
              autofocus
            >
              {props.loading ? 'Memproses...' : props.confirmLabel || 'Ya, Lanjutkan'}
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
};

export default ConfirmModal;
