import { Component, createSignal, createResource, createEffect, createMemo, onMount, onCleanup, For, Show } from 'solid-js';
import { A, useSearchParams } from '@solidjs/router';
import { getDashboard, getTrips, type Trip } from '../api';
import StatusBadge from '../components/StatusBadge';
import { SearchIcon, MapPinIcon, CalendarIcon, PlusIcon, PlaneIcon, LayoutGridIcon, ListIcon, ChevronLeftIcon, ChevronRightIcon, XIcon, DownloadIcon } from '../components/Icons';
import { formatRp, formatSignedRp } from '../store/privacy';
import { formatDateShortIndo, getTripDays } from '../utils/date';

const formatDates = (start: string, end: string) => {
  if (!start) return '';
  const days = getTripDays(start, end);
  const suffix = days > 0 ? ` (${days} hari)` : '';
  if (!end || start === end) return `${formatDateShortIndo(start)}${suffix}`;
  return `${formatDateShortIndo(start)} - ${formatDateShortIndo(end)}${suffix}`;
};

const Dashboard: Component = () => {
  const [dashboard, { refetch: refetchDashboard }] = createResource(getDashboard);
  const [trips, { refetch: refetchTrips }] = createResource(getTrips);

  onMount(() => {
    const onRefresh = () => {
      refetchDashboard();
      refetchTrips();
    };
    window.addEventListener('perjadin:refresh', onRefresh);
    onCleanup(() => window.removeEventListener('perjadin:refresh', onRefresh));
  });

  const [searchParams] = useSearchParams();
  const initialQ = typeof searchParams.q === 'string' ? searchParams.q : '';
  const initialYear = typeof searchParams.year === 'string' ? searchParams.year : '';
  const rawStatus = typeof searchParams.status === 'string' ? searchParams.status : 'all';
  const validStatuses = ['all', 'berlangsung', 'selesai', 'talangan', 'lunas'];
  const initialStatus = validStatuses.includes(rawStatus) ? rawStatus : 'all';

  const PAGE_SIZE = 10;
  const savedView = typeof window !== 'undefined' ? localStorage.getItem('perjadin_view_mode') : null;
  const [searchQuery, setSearchQuery] = createSignal(initialQ);
  const [selectedYear, setSelectedYear] = createSignal<string>(initialYear);
  const [statusFilter, setStatusFilter] = createSignal<string>(initialStatus);
  const [prosesSubFilter, setProsesSubFilter] = createSignal<'all' | 'selesai' | 'diajukan'>('all');
  const [viewMode, setViewMode] = createSignal<'grid' | 'list'>(savedView === 'list' ? 'list' : 'grid');
  const [currentPage, setCurrentPage] = createSignal(1);

  const availableYears = createMemo(() => {
    const years = new Set<string>();
    for (const t of trips() || []) {
      if (t.tanggal_mulai && t.tanggal_mulai.length >= 4) {
        years.add(t.tanggal_mulai.slice(0, 4));
      }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  });

  const changeViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem('perjadin_view_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  createEffect(() => {
    searchQuery();
    selectedYear();
    statusFilter();
    prosesSubFilter();
    setCurrentPage(1);
  });

  const filteredTrips = createMemo(() => {
    const list = trips() || [];
    const query = searchQuery().toLowerCase().trim();
    const year = selectedYear();
    const status = statusFilter();

    return list.filter((t) => {
      const matchYear = !year || (t.tanggal_mulai || '').startsWith(year);

      const matchSearch =
        !query ||
        t.nama.toLowerCase().includes(query) ||
        t.tujuan.toLowerCase().includes(query) ||
        (t.lokasi_acara || '').toLowerCase().includes(query) ||
        (t.catatan || '').toLowerCase().includes(query);

      const matchStatus =
        status === 'all'
          ? true
          : status === 'talangan'
          ? t.status !== 'lunas' && (t.talangan_count ?? 0) > 0
          : status === 'selesai'
          ? prosesSubFilter() === 'all'
            ? t.status === 'selesai' || t.status === 'diajukan'
            : t.status === prosesSubFilter()
          : t.status === status;

      return matchYear && matchSearch && matchStatus;
    });
  });

  const filteredNetSummary = createMemo(() => {
    let total = 0;
    let paidCount = 0;
    for (const t of filteredTrips()) {
      const net = getNetIncome(t);
      if (net !== null) {
        total += net;
        paidCount++;
      }
    }
    return { total, paidCount };
  });

  const totalPages = createMemo(() => Math.max(1, Math.ceil(filteredTrips().length / PAGE_SIZE)));
  const safePage = () => Math.min(currentPage(), totalPages());
  const paginatedTrips = createMemo(() => {
    const start = (safePage() - 1) * PAGE_SIZE;
    return filteredTrips().slice(start, start + PAGE_SIZE);
  });

  const goToPage = (page: number) => {
    const next = Math.max(1, Math.min(totalPages(), page));
    setCurrentPage(next);
    document.getElementById('trip-list-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const getPersonalExpense = (trip: Trip) =>
    trip.pengeluaran_pribadi ?? trip.total_pengeluaran;

  const getNetIncome = (trip: Trip): number | null => {
    if (trip.uang_bersih != null) return trip.uang_bersih;
    if (trip.uang_dinas != null) return trip.uang_dinas - getPersonalExpense(trip);
    return null;
  };

  const handleExportCsv = () => {
    const rows = filteredTrips();
    if (rows.length === 0) return;
    const esc = (val: string | number | null | undefined) => {
      const s = val == null ? '' : String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = [
      'Nama Perjalanan',
      'Tujuan',
      'Lokasi Acara',
      'Tanggal Mulai',
      'Tanggal Selesai',
      'Status',
      'Estimasi Monita',
      'Masuk Rekening',
      'Pengeluaran Pribadi',
      'Dibayar Koperasi',
      'Uang Bersih',
      'Tanggal Dibayar',
    ];
    const lines = [
      header.join(','),
      ...rows.map((t) => {
        const net = getNetIncome(t);
        return [
          esc(t.nama),
          esc(t.tujuan),
          esc(t.lokasi_acara),
          esc(t.tanggal_mulai),
          esc(t.tanggal_selesai),
          esc(t.status),
          esc(t.nominal_monita),
          esc(t.uang_dinas),
          esc(getPersonalExpense(t)),
          esc(t.talangan_koperasi ?? 0),
          esc(net),
          esc(t.tanggal_dibayar),
        ].join(',');
      }),
    ];
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `perjadin-rekap${selectedYear() ? '-' + selectedYear() : ''}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div class="page">
      <h1 class="sr-only">Ringkasan dan Daftar Perjalanan Dinas</h1>
      {/* Top Financial Overview */}
      <Show when={dashboard()}>
        <div class="ledger-summary-band">
          <div class="ledger-metric-cell">
            <span class="ledger-metric-label">Estimasi belum cair</span>
            <span class="ledger-metric-val text-sky amount">{formatRp(dashboard()!.estimasi_belum_cair)}</span>
            <span class="ledger-metric-sub">Total Monita dinas aktif</span>
          </div>
          <div
            class="ledger-metric-cell"
            role="button"
            tabIndex={0}
            style="cursor: pointer;"
            title="Ketuk untuk melihat perjalanan dengan pengeluaran talangan"
            onClick={() => {
              setStatusFilter('talangan');
              document.getElementById('trip-list-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setStatusFilter('talangan');
                document.getElementById('trip-list-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }}
          >
            <span class="ledger-metric-label">Talangan belum lunas ↗</span>
            <span class="ledger-metric-val text-amber amount">{formatRp(dashboard()!.belum_lunas)}</span>
            <span class="ledger-metric-sub">Pengeluaran talangan dinas aktif</span>
          </div>
          <div class="ledger-metric-cell">
            <span class="ledger-metric-label">Masuk rekening bulan lalu</span>
            <span class="ledger-metric-val text-emerald amount">{formatRp(dashboard()!.pemasukan_bulan_lalu)}</span>
            <span class="ledger-metric-sub">Total cair dinas selesai</span>
          </div>
        </div>
      </Show>

      {/* Search & Connected Segmented Status Filter */}
      <div id="trip-list-section" class="search-filter-box">
        <div class="search-filter-row">
          <div class="search-controls-left">
            <div class="search-input-wrap">
              <span class="search-input-icon">
                <SearchIcon size={16} />
              </span>
              <input
                class="form-control"
                placeholder="Cari perjalanan, kota, lokasi, atau catatan..."
                value={searchQuery()}
                onInput={(e) => setSearchQuery(e.currentTarget.value)}
                style={searchQuery() ? 'padding-right: 2.5rem;' : undefined}
              />
              <Show when={searchQuery()}>
                <button
                  type="button"
                  class="search-clear-btn"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus kata kunci"
                  title="Hapus"
                >
                  <XIcon size={14} />
                </button>
              </Show>
            </div>
            <Show when={availableYears().length > 1}>
              <select
                class="form-control dashboard-year-select"
                aria-label="Filter tahun perjalanan"
                value={selectedYear()}
                onChange={(e) => setSelectedYear(e.currentTarget.value)}
              >
                <option value="">Semua thn</option>
                <For each={availableYears()}>
                  {(yr) => <option value={yr}>{yr}</option>}
                </For>
              </select>
            </Show>
          </div>

          <div class="segmented-filter" role="tablist" aria-label="Filter status perjalanan">
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter() === 'all'}
              class={`segmented-filter-btn ${statusFilter() === 'all' ? 'active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              Semua ({trips()?.length || 0})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter() === 'berlangsung'}
              class={`segmented-filter-btn ${statusFilter() === 'berlangsung' ? 'active' : ''}`}
              onClick={() => setStatusFilter('berlangsung')}
            >
              Berlangsung
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter() === 'selesai'}
              class={`segmented-filter-btn ${statusFilter() === 'selesai' ? 'active' : ''}`}
              onClick={() => setStatusFilter('selesai')}
            >
              Proses
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter() === 'talangan'}
              class={`segmented-filter-btn ${statusFilter() === 'talangan' ? 'active' : ''}`}
              onClick={() => setStatusFilter('talangan')}
            >
              Ada Talangan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter() === 'lunas'}
              class={`segmented-filter-btn ${statusFilter() === 'lunas' ? 'active' : ''}`}
              onClick={() => setStatusFilter('lunas')}
            >
              Selesai
            </button>
          </div>
        </div>

        <Show when={statusFilter() === 'selesai'}>
          <div class="sub-filter-bar">
            <div class="segmented-filter segmented-filter-sub" role="tablist" aria-label="Sub-filter status proses">
              <button
                type="button"
                role="tab"
                aria-selected={prosesSubFilter() === 'all'}
                class={`segmented-filter-btn ${prosesSubFilter() === 'all' ? 'active' : ''}`}
                onClick={() => setProsesSubFilter('all')}
              >
                Semua Proses
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={prosesSubFilter() === 'selesai'}
                class={`segmented-filter-btn ${prosesSubFilter() === 'selesai' ? 'active' : ''}`}
                onClick={() => setProsesSubFilter('selesai')}
              >
                Urus Berkas (Belum TTD)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={prosesSubFilter() === 'diajukan'}
                class={`segmented-filter-btn ${prosesSubFilter() === 'diajukan' ? 'active' : ''}`}
                onClick={() => setProsesSubFilter('diajukan')}
              >
                Proses Pembayaran (Sudah TTD)
              </button>
            </div>
          </div>
        </Show>
      </div>

      {/* Heading */}
      <div class="section-heading">
        <div class="section-heading-info">
          <h2 style="margin: 0;">Daftar perjalanan</h2>
          <span style="font-size: 0.8125rem; color: var(--text-muted);">
            {filteredTrips().length} perjalanan ditemukan
            <Show when={filteredNetSummary().paidCount > 0}>
              {' · '}Total bersih{' '}
              <strong class={`amount ${filteredNetSummary().total >= 0 ? 'text-emerald' : 'text-rose'}`}>
                {formatRp(filteredNetSummary().total)}
              </strong>
            </Show>
          </span>
        </div>
        <div class="section-heading-actions">
          <Show when={filteredTrips().length > 0}>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={handleExportCsv}
              title="Unduh rekap CSV sesuai filter"
              aria-label="Export rekap CSV"
            >
              <DownloadIcon size={14} />
              <span>CSV</span>
            </button>
          </Show>
          <div class="view-toggle-group" role="group" aria-label="Mode tampilan daftar">
            <button
              type="button"
              class={`view-toggle-btn ${viewMode() === 'grid' ? 'active' : ''}`}
              onClick={() => changeViewMode('grid')}
              aria-label="Tampilan Grid"
              title="Tampilan Grid"
            >
              <LayoutGridIcon size={15} />
            </button>
            <button
              type="button"
              class={`view-toggle-btn ${viewMode() === 'list' ? 'active' : ''}`}
              onClick={() => changeViewMode('list')}
              aria-label="Tampilan List"
              title="Tampilan List"
            >
              <ListIcon size={15} />
            </button>
          </div>
          <A href="/trips/new" class="btn btn-primary btn-sm">
            <PlusIcon size={14} />
            <span>Perjalanan</span>
          </A>
        </div>
      </div>

      {/* Trip List & Empty State */}
      <Show
        when={!trips.loading}
        fallback={
          <div class="trips-grid">
            <For each={[1, 2, 3, 4]}>
              {() => (
                <div class="ticket-card" style="pointer-events: none;">
                  <div style="display: flex; justify-content: space-between; margin-bottom: 0.75rem;">
                    <div class="skeleton" style="height: 18px; width: 55%;" />
                    <div class="skeleton" style="height: 22px; width: 90px; border-radius: 9999px;" />
                  </div>
                  <div class="skeleton" style="height: 14px; width: 45%; margin-bottom: 0.375rem;" />
                  <div class="skeleton" style="height: 14px; width: 65%; margin-bottom: 1rem;" />
                  <div style="display: flex; justify-content: space-between; padding-top: 0.75rem; border-top: 1px solid var(--border-subtle);">
                    <div class="skeleton" style="height: 20px; width: 90px;" />
                    <div class="skeleton" style="height: 20px; width: 90px;" />
                  </div>
                </div>
              )}
            </For>
          </div>
        }
      >
        <Show
          when={filteredTrips().length > 0}
          fallback={
            <div class="empty-state">
              <div class="empty-state-icon">
                <PlaneIcon size={22} />
              </div>
              <h3 style="margin-bottom: 0.25rem;">
                {searchQuery() || statusFilter() !== 'all' ? 'Tidak ada hasil yang cocok' : 'Belum ada perjalanan'}
              </h3>
              <p style="font-size: 0.8125rem; margin: 0 auto 1.25rem auto;">
                {searchQuery() || statusFilter() !== 'all'
                  ? 'Coba ubah kata kunci atau filter status.'
                  : 'Mulai catat perjalanan dinas dan pengeluaran kamu.'}
              </p>
              <Show when={!searchQuery() && statusFilter() === 'all'}>
                <A href="/trips/new" class="btn btn-primary btn-sm">
                  <PlusIcon size={14} /> Buat Perjalanan
                </A>
              </Show>
            </div>
          }
        >
          <div class={viewMode() === 'list' ? 'trips-list' : 'trips-grid'}>
            <For each={paginatedTrips()}>
              {(trip) => {
                const personal = () => getPersonalExpense(trip);
                const netIncome = () => getNetIncome(trip);
                const koperasi = () => trip.talangan_koperasi ?? 0;
                const hasMonita = () =>
                  netIncome() === null && trip.nominal_monita != null && trip.nominal_monita > 0;
                const estNet = () =>
                  hasMonita() ? trip.nominal_monita! - personal() : null;

                const progressPercent = () => {
                  if (netIncome() !== null && trip.uang_dinas! > 0) {
                    return Math.min(Math.round((personal() * 100) / trip.uang_dinas!), 100);
                  }
                  if (hasMonita()) {
                    return Math.min(Math.round((personal() * 100) / trip.nominal_monita!), 100);
                  }
                  return null;
                };

                const progressColor = () => {
                  if (netIncome() !== null && trip.uang_dinas! > 0) {
                    const ratio = personal() / trip.uang_dinas!;
                    if (ratio > 1) return 'var(--rose)';
                    if (ratio > 0.8) return 'var(--amber)';
                    return 'var(--emerald)';
                  }
                  if (hasMonita()) {
                    return personal() > trip.nominal_monita! ? 'var(--rose)' : 'var(--sky)';
                  }
                  return 'var(--sky)';
                };

                return (
                  <A
                    href={statusFilter() === 'talangan' ? `/trips/${trip.id}?filter=talangan` : `/trips/${trip.id}`}
                    class={`ticket-card ${trip.status === 'berlangsung' ? 'ticket-card-active' : ''}`}
                  >
                    <Show
                      when={viewMode() === 'grid'}
                      fallback={
                        <div class="ticket-list-row">
                          <div class="ticket-list-top">
                            <span class="ticket-list-title">{trip.nama}</span>
                            <StatusBadge status={trip.status} />
                          </div>
                          <div class="ticket-list-bottom">
                            <span class="ticket-list-meta">
                              {trip.tujuan} · {formatDates(trip.tanggal_mulai, trip.tanggal_selesai)}
                            </span>
                            <Show
                              when={netIncome() !== null}
                              fallback={
                                <Show
                                  when={hasMonita()}
                                  fallback={
                                    <span class="ticket-list-right">
                                      <span class="ticket-list-meta">Keluar</span>
                                      <span class="ticket-list-amount amount">{formatRp(personal())}</span>
                                    </span>
                                  }
                                >
                                  <span class="ticket-list-right">
                                    <span class="ticket-list-meta">Est. bersih</span>
                                    <span class={`ticket-list-amount amount ${estNet()! >= 0 ? 'text-sky' : 'text-rose'}`}>
                                      {formatSignedRp(estNet()!)}
                                    </span>
                                  </span>
                                </Show>
                              }
                            >
                              <span class="ticket-list-right">
                                <span class="ticket-list-meta">Bersih</span>
                                <span class={`ticket-list-amount amount ${netIncome()! >= 0 ? 'text-emerald' : 'text-rose'}`}>
                                  {formatSignedRp(netIncome()!)}
                                </span>
                              </span>
                            </Show>
                          </div>
                        </div>
                      }
                    >
                      <div class="ticket-inner">
                        <div class="ticket-header">
                          <span class="ticket-title">{trip.nama}</span>
                          <StatusBadge status={trip.status} />
                        </div>

                        <div class="ticket-route">
                          <span style="display: inline-flex; align-items: center; gap: 0.25rem;">
                            <MapPinIcon size={14} style="color: var(--text-muted); flex-shrink: 0;" />
                            <span>{trip.tujuan}</span>
                          </span>
                          <span style="color: var(--text-muted);">·</span>
                          <span style="display: inline-flex; align-items: center; gap: 0.25rem; white-space: nowrap;">
                            <CalendarIcon size={14} style="color: var(--text-muted); flex-shrink: 0;" />
                            <span>{formatDates(trip.tanggal_mulai, trip.tanggal_selesai)}</span>
                          </span>
                        </div>

                        <div class="ticket-finance">
                          <Show
                            when={netIncome() !== null}
                            fallback={
                              <Show
                                when={hasMonita()}
                                fallback={
                                  <>
                                    <div class="ticket-finance-main">
                                      <span class="ticket-finance-label">Pengeluaran pribadi</span>
                                      <span class="ticket-finance-val amount">{formatRp(personal())}</span>
                                    </div>
                                    <div class="ticket-finance-breakdown">
                                      <span>Nominal cair belum diisi</span>
                                      <span>Menunggu cair</span>
                                    </div>
                                  </>
                                }
                              >
                                <div class="ticket-finance-main">
                                  <span class="ticket-finance-label">
                                    {estNet()! >= 0 ? 'Est. uang bersih' : 'Melebihi estimasi'}
                                  </span>
                                  <span class={`ticket-finance-val amount ${estNet()! >= 0 ? 'text-sky' : 'text-rose'}`}>
                                    {formatSignedRp(estNet()!)}
                                  </span>
                                </div>
                                <Show when={progressPercent() !== null}>
                                  <div class="ticket-progress-track">
                                    <div
                                      class="ticket-progress-fill"
                                      style={{
                                        width: `${progressPercent()}%`,
                                        background: progressColor(),
                                      }}
                                    />
                                  </div>
                                </Show>
                                <div class="ticket-finance-breakdown amount">
                                  <span>Est. Monita {formatRp(trip.nominal_monita!)}</span>
                                  <span>Keluar pribadi {formatRp(personal())}</span>
                                </div>
                              </Show>
                            }
                          >
                            <div class="ticket-finance-main">
                              <span class="ticket-finance-label">
                                {netIncome()! >= 0 ? 'Uang bersih' : 'Kurang dana'}
                              </span>
                              <span class={`ticket-finance-val amount ${netIncome()! >= 0 ? 'text-emerald' : 'text-rose'}`}>
                                {formatSignedRp(netIncome()!)}
                              </span>
                            </div>
                            <Show when={progressPercent() !== null}>
                              <div class="ticket-progress-track">
                                <div
                                  class="ticket-progress-fill"
                                  style={{
                                    width: `${progressPercent()}%`,
                                    background: progressColor(),
                                  }}
                                />
                              </div>
                            </Show>
                            <div class="ticket-finance-breakdown amount">
                              <span>Cair {formatRp(trip.uang_dinas!)}</span>
                              <span>Keluar pribadi {formatRp(personal())}</span>
                            </div>
                          </Show>

                          <Show when={koperasi() > 0}>
                            <div class="ticket-koperasi-note">
                              Di luar ini: <span class="amount">{formatRp(koperasi())}</span> dibayar koperasi
                            </div>
                          </Show>
                        </div>
                      </div>
                    </Show>
                  </A>
                );
              }}
            </For>
          </div>

          <Show when={totalPages() > 1}>
            <div class="pagination-bar" aria-label="Navigasi halaman perjalanan">
              <button
                type="button"
                class="btn btn-sm btn-secondary"
                disabled={safePage() <= 1}
                onClick={() => goToPage(safePage() - 1)}
              >
                <ChevronLeftIcon size={14} />
                <span>Sebelumnya</span>
              </button>
              <span class="pagination-info num">
                Hal {safePage()} / {totalPages()}
              </span>
              <button
                type="button"
                class="btn btn-sm btn-secondary"
                disabled={safePage() >= totalPages()}
                onClick={() => goToPage(safePage() + 1)}
              >
                <span>Berikutnya</span>
                <ChevronRightIcon size={14} />
              </button>
            </div>
          </Show>
        </Show>
      </Show>
    </div>
  );
};

export default Dashboard;
