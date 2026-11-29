import { Component, For } from 'solid-js';
import { toasts, dismissToast } from '../store/toast';
import { CheckIcon, XIcon } from './Icons';

const ToastContainer: Component = () => {
  return (
    <div class="toast-stack" aria-live="polite" aria-atomic="true">
      <For each={toasts()}>
        {(item) => (
          <div class={`toast-item toast-${item.type}`} role="status">
            <span class="toast-icon">
              {item.type === 'success' ? (
                <CheckIcon size={15} />
              ) : item.type === 'error' ? (
                <XIcon size={15} />
              ) : (
                <span class="toast-dot" />
              )}
            </span>
            <span class="toast-message">{item.message}</span>
            <button
              type="button"
              class="toast-close"
              onClick={() => dismissToast(item.id)}
              aria-label="Tutup notifikasi"
            >
              <XIcon size={13} />
            </button>
          </div>
        )}
      </For>
    </div>
  );
};

export default ToastContainer;
