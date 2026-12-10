import { createSignal } from 'solid-js';

export type ThemeMode = 'system' | 'light' | 'dark';

const THEME_KEY = 'perjadin_theme';

function readStoredTheme(): ThemeMode {
  if (typeof localStorage === 'undefined') return 'system';
  const v = localStorage.getItem(THEME_KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

function applyTheme(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  if (mode === 'light' || mode === 'dark') {
    document.documentElement.setAttribute('data-theme', mode);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

const initial = readStoredTheme();
applyTheme(initial);

export const [theme, setThemeSignal] = createSignal<ThemeMode>(initial);

export function setTheme(mode: ThemeMode) {
  setThemeSignal(mode);
  applyTheme(mode);
  try {
    if (mode === 'system') {
      localStorage.removeItem(THEME_KEY);
    } else {
      localStorage.setItem(THEME_KEY, mode);
    }
  } catch {
    // ignore storage errors
  }
}

export function cycleTheme() {
  const cur = theme();
  const next: ThemeMode = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system';
  setTheme(next);
}
