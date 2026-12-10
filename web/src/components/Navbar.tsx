import { Component, Show } from 'solid-js';
import { A, useLocation } from '@solidjs/router';
import { logout, type User } from '../api';
import { PlaneIcon, LogoutIcon, EyeIcon, EyeOffIcon, SunIcon, MoonIcon, MonitorIcon } from './Icons';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import { hideAmounts, toggleHideAmounts } from '../store/privacy';
import { theme, cycleTheme } from '../store/theme';

const Navbar: Component<{ user: User | null; onLogout: () => void }> = (props) => {
  const location = useLocation();

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/' || location.pathname.startsWith('/trips');
    return location.pathname.startsWith(path);
  };

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      props.onLogout();
    }
  };

  return (
    <Show when={props.user}>
      <header class="navbar-wrapper">
        <nav class="navbar" aria-label="Navigasi utama">
          <div style="display: flex; align-items: center; gap: 1.5rem;">
            <A href="/" class="nav-brand">
              <div class="nav-brand-glyph">
                <PlaneIcon size={16} strokeWidth={2.2} />
              </div>
              <span>Perjadin</span>
            </A>

            <div class="nav-links-desktop">
              <A href="/" class={`nav-link-item ${isActive('/') ? 'active' : ''}`}>
                Perjalanan
              </A>
              <A href="/analytics" class={`nav-link-item ${isActive('/analytics') ? 'active' : ''}`}>
                Analitik
              </A>
              <Show when={props.user?.role === 'admin'}>
                <A href="/admin" class={`nav-link-item ${isActive('/admin') ? 'active' : ''}`}>
                  Admin
                </A>
              </Show>
            </div>
          </div>

          <div class="nav-right">
            <WorkspaceSwitcher />
            <button
              type="button"
              onClick={cycleTheme}
              class="btn-icon-subtle"
              title={
                theme() === 'dark'
                  ? 'Tema: Gelap (ketuk untuk ubah)'
                  : theme() === 'light'
                  ? 'Tema: Terang (ketuk untuk ubah)'
                  : 'Tema: Ikuti Sistem (ketuk untuk ubah)'
              }
              aria-label="Ubah tema tampilan"
            >
              <Show when={theme() === 'dark'} fallback={<Show when={theme() === 'light'} fallback={<MonitorIcon size={16} />}><SunIcon size={16} /></Show>}>
                <MoonIcon size={16} />
              </Show>
            </button>
            <button
              type="button"
              onClick={toggleHideAmounts}
              class="btn-icon-subtle"
              title={hideAmounts() ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              aria-label={hideAmounts() ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              style={hideAmounts() ? 'color: var(--accent); background: var(--accent-tint);' : undefined}
            >
              <Show when={hideAmounts()} fallback={<EyeIcon size={16} />}>
                <EyeOffIcon size={16} />
              </Show>
            </button>
            <span class="nav-user-pill">{props.user!.name}</span>
            <button
              type="button"
              onClick={handleLogout}
              class="btn-icon-subtle"
              title="Keluar"
              aria-label="Keluar dari akun"
            >
              <LogoutIcon size={16} />
            </button>
          </div>
        </nav>
      </header>
    </Show>
  );
};

export default Navbar;
