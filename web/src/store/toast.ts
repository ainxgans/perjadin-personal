import { createSignal } from 'solid-js';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

const [toasts, setToasts] = createSignal<ToastItem[]>([]);
let nextId = 1;

export const dismissToast = (id: number) => {
  setToasts((prev) => prev.filter((t) => t.id !== id));
};

export const showToast = (message: string, type: ToastType = 'info', durationMs = 3000) => {
  const id = nextId++;
  setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
  if (durationMs > 0) {
    setTimeout(() => dismissToast(id), durationMs);
  }
  return id;
};

export const toast = {
  success: (msg: string, durationMs = 2800) => showToast(msg, 'success', durationMs),
  error: (msg: string, durationMs = 4000) => showToast(msg, 'error', durationMs),
  info: (msg: string, durationMs = 3000) => showToast(msg, 'info', durationMs),
};

export { toasts };
