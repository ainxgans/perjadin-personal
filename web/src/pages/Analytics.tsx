import { Component, createResource, createSignal, createMemo, onMount, onCleanup, For, Show } from 'solid-js';
import { A } from '@solidjs/router';
import { getAnalytics, type DestinationStat } from '../api';
import { ArrowLeftIcon } from '../components/Icons';
import { formatRp } from '../store/privacy';

const COLORS = [
  '#0f6b52', // Transit Pine
  '#1d4ed8', // Cobalt Ink
  '#a15207', // Ochre Amber
  '#6d28d9', // Deep Plum
  '#0e7490', // Mineral Teal
  '#be123c', // Crimson
  '#475569', // Architectural Slate
];

const Analytics: Component = () => {
  const [selectedYear, setSelectedYear] = createSignal<number | null>(null);
  const [activeCity, setActiveCity] = createSignal<string | null>(null);
  const [data, { refetch }] = createResource(
    () => ({ year: selectedYear() }),
    ({ year }) => getAnalytics(year || undefined)
  );

  const citySlices = createMemo(() => {
    const raw: DestinationStat[] = data()?.destinations || [];
    if (raw.length === 0) return [];
    const grouped: DestinationStat[] =
      raw.length <= 6
        ? raw
        : [
            ...raw.slice(0, 5),
            {
              tujuan: 'Lainnya',
              trip_count: raw.slice(5).reduce((sum, d) => sum + d.trip_count, 0),
              percentage: raw.slice(5).reduce((sum, d) => sum + d.percentage, 0),
            },
          ];

    const total = grouped.reduce((sum, d) => sum + d.trip_count, 0);
    const radius = 42;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;

    return grouped.map((item, idx) => {
      const fraction = total > 0 ? item.trip_count / total : 0;
      const dash = fraction * circumference;
      const offset = -cumulative;
      cumulative += dash;
      return {
        ...item,
        color: COLORS[idx % COLORS.length],
        dash,
        gap: Math.max(0, circumference - dash),
        offset,
        pctDisplay: total > 0 ? Math.round((item.trip_count * 100) / total) : item.percentage,
      };
    });
  });

  const activeCitySlice = createMemo(() => {
    const name = activeCity();
    if (!name) return null;
    return citySlices().find((s) => s.tujuan === name) || null;
  });

  const totalCityTrips = createMemo(() =>
    (data()?.destinations || []).reduce((sum, d) => sum + d.trip_count, 0)
  );

  onMount(() => {
    const onRefresh = () => refetch();
    window.addEventListener('perjadin:refresh', onRefresh);
    onCleanup(() => window.removeEventListener('perjadin:refresh', onRefresh));
  });

  return (
    <div class="page" style="padding-bottom: 6rem;">
      <div style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1.25rem;">
        <A href="/" class="btn-icon-subtle" aria-label="Kembali ke Dashboard">
          <ArrowLeftIcon size={16} />
        </A>
        <div>
          <h1 style="font-size: 1.125rem; font-weight: 800; color: var(--text-primary); margin: 0;">
            Analitik Keuangan
          </h1>
          <p style="font-size: 0.8125rem; color: var(--text-muted); margin: 0;">
            Distribusi pengeluaran &amp; arus kas dinas
          </p>
        </div>
      </div>

      {/* Year Filter */}
      <Show when={data()?.available_years && data()!.available_years!.length > 0}>
        <div style="margin-bottom: 1.25rem;">
          <div class="segmented-filter" role="tablist" aria-label="Filter tahun">
            <button
              type="button"
              class={`segmented-filter-btn ${selectedYear() === null ? 'active' : ''}`}
              onClick={() => setSelectedYear(null)}
            >
              Semua Tahun
            </button>
            <For each={data()!.available_years}>
              {(yr) => (
                <button
                  type="button"
                  class={`segmented-filter-btn ${selectedYear() === yr ? 'active' : ''}`}
                  onClick={() => setSelectedYear(yr)}
                >
                  {yr}
                </button>
              )}
            </For>
          </div>
        </div>
      </Show>

      <Show
        when={data()}
        fallback={
          <>
            <div class="doppel-card" style="margin-bottom: 1rem; pointer-events: none;">
              <div class="doppel-inner">
                <div class="skeleton" style="height: 18px; width: 45%; margin-bottom: 1rem;" />
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                  <div class="skeleton" style="height: 44px; width: 100%;" />
                  <div class="skeleton" style="height: 44px; width: 100%;" />
                </div>
              </div>
            </div>
            <div class="analytics-bento">
              <div class="doppel-card" style="margin-bottom: 0; pointer-events: none;">
                <div class="doppel-inner">
                  <div class="skeleton" style="height: 14px; width: 60%; margin-bottom: 0.5rem;" />
                  <div class="skeleton" style="height: 22px; width: 45%;" />
                </div>
              </div>
              <div class="doppel-card" style="margin-bottom: 0; pointer-events: none;">
                <div class="doppel-inner">
                  <div class="skeleton" style="height: 14px; width: 60%; margin-bottom: 0.5rem;" />
                  <div class="skeleton" style="height: 22px; width: 65%;" />
                </div>
              </div>
              <div class="doppel-card" style="margin-bottom: 0; pointer-events: none;">
                <div class="doppel-inner">
                  <div class="skeleton" style="height: 14px; width: 60%; margin-bottom: 0.5rem;" />
                  <div class="skeleton" style="height: 22px; width: 55%;" />
                </div>
              </div>
            </div>
          </>
        }
      >
        {/* Cashflow Summary Card */}
        <div class="doppel-card" style="margin-bottom: 1rem;">
          <div class="doppel-inner">
            <h2 style="font-size: 0.9375rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.875rem;">
              Ringkasan arus kas dinas
            </h2>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
              <div>
                <span style="font-size: 0.8125rem; color: var(--text-muted); display: block; margin-bottom: 0.25rem;">
                  Total masuk rekening
                </span>
                <span class="amount text-emerald" style="font-size: 1.125rem; font-weight: 800; display: block;">
                  {formatRp(data()!.total_uang_dinas_rp)}
                </span>
              </div>
              <div>
                <span style="font-size: 0.8125rem; color: var(--text-muted); display: block; margin-bottom: 0.25rem;">
                  Total pengeluaran pribadi
                </span>
                <span class="amount text-rose" style="font-size: 1.125rem; font-weight: 800; display: block;">
                  {formatRp(data()!.personal_expenses_rp ?? data()!.total_expenses_rp)}
                </span>
                <Show when={data()!.personal_expenses_rp != null && data()!.total_expenses_rp > data()!.personal_expenses_rp!}>
                  <span style="font-size: 0.8125rem; color: var(--text-muted); display: block; margin-top: 0.25rem;">
                    Total termasuk koperasi: {formatRp(data()!.total_expenses_rp)}
                  </span>
                </Show>
              </div>
            </div>
          </div>
        </div>

        {/* Metric Band */}
        <div class="analytics-metrics-band">
          <div class="analytics-metric-cell">
            <span class="analytics-metric-label">Total perjalanan</span>
            <div class="amount text-sky analytics-metric-val">
              {data()!.total_trips ?? '-'} <span class="analytics-metric-unit">dinas</span>
            </div>
          </div>

          <div class="analytics-metric-cell">
            <span class="analytics-metric-label">Rata-rata per dinas</span>
            <div class="amount analytics-metric-val">
              {formatRp(data()!.average_expense_trip)}
            </div>
          </div>

          <div class="analytics-metric-cell">
            <span class="analytics-metric-label">Total hari dinas</span>
            <div class="amount text-emerald analytics-metric-val">
              {data()!.total_days} <span class="analytics-metric-unit">hari</span>
            </div>
          </div>

          <div class="analytics-metric-cell">
            <span class="analytics-metric-label">Belanja harian</span>
            <div class="amount text-amber analytics-metric-val">
              {formatRp(data()!.daily_burn_rate)} <span class="analytics-metric-unit">/hari</span>
            </div>
          </div>

          <div class="analytics-metric-cell">
            <span class="analytics-metric-label">Porsi talangan pribadi</span>
            <div class="amount analytics-metric-val">
              {data()!.personal_share_pct}%
            </div>
            <div class="analytics-metric-sub">dari total belanja</div>
          </div>

          <div class="analytics-metric-cell">
            <span class="analytics-metric-label">Total uang bersih</span>
            <div
              class={'amount analytics-metric-val ' + ((data()!.total_uang_bersih_rp ?? 0) >= 0 ? 'text-emerald' : 'text-rose')}
            >
              {formatRp(data()!.total_uang_bersih_rp ?? 0)}
            </div>
            <div class="analytics-metric-sub">
              {data()!.paid_trips_count ?? 0} dinas sudah cair
            </div>
          </div>
        </div>

        {/* Visited Cities Pie Chart */}
        <div class="doppel-card" style="margin-bottom: 1rem;">
          <div class="doppel-inner">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
              <h2 style="font-size: 0.9375rem; font-weight: 700; color: var(--text-primary); margin: 0;">
                Kota yang dikunjungi
              </h2>
              <span style="font-size: 0.8125rem; color: var(--text-muted);">
                {(data()!.destinations || []).length} kota
              </span>
            </div>

            <Show
              when={citySlices().length > 0}
              fallback={
                <p style="font-size: 0.8125rem; color: var(--text-muted); padding: 1rem 0; text-align: center;">
                  Belum ada perjalanan yang tercatat.
                </p>
              }
            >
              <div class="pie-chart-layout">
                <div class="pie-svg-wrap">
                  <svg viewBox="0 0 120 120" class="pie-svg" role="img" aria-label="Grafik proporsi kota yang dikunjungi">
                    <circle
                      cx="60"
                      cy="60"
                      r="42"
                      fill="none"
                      stroke="var(--bg-surface-elevated)"
                      stroke-width="20"
                    />
                    <For each={citySlices()}>
                      {(slice) => {
                        const isDimmed = () => activeCity() !== null && activeCity() !== slice.tujuan;
                        return (
                          <circle
                            cx="60"
                            cy="60"
                            r="42"
                            fill="none"
                            stroke={slice.color}
                            stroke-width={activeCity() === slice.tujuan ? '23' : '20'}
                            stroke-dasharray={`${slice.dash} ${slice.gap}`}
                            stroke-dashoffset={slice.offset}
                            transform="rotate(-90 60 60)"
                            style={{
                              cursor: 'pointer',
                              opacity: isDimmed() ? 0.35 : 1,
                              transition: 'opacity 150ms ease, stroke-width 150ms ease',
                            }}
                            onMouseEnter={() => setActiveCity(slice.tujuan)}
                            onMouseLeave={() => setActiveCity(null)}
                            onClick={() =>
                              setActiveCity((prev) => (prev === slice.tujuan ? null : slice.tujuan))
                            }
                          />
                        );
                      }}
                    </For>
                  </svg>
                  <div class="pie-center-label">
                    <span class="pie-center-val amount">
                      {activeCitySlice() ? activeCitySlice()!.trip_count : totalCityTrips()}
                    </span>
                    <span class="pie-center-sub">
                      {activeCitySlice() ? activeCitySlice()!.tujuan : 'total dinas'}
                    </span>
                  </div>
                </div>

                <div class="pie-legend">
                  <For each={citySlices()}>
                    {(slice) => {
                      const isActive = () => activeCity() === slice.tujuan;
                      return (
                        <button
                          type="button"
                          class={`pie-legend-row ${isActive() ? 'active' : ''}`}
                          onMouseEnter={() => setActiveCity(slice.tujuan)}
                          onMouseLeave={() => setActiveCity(null)}
                          onClick={() =>
                            setActiveCity((prev) => (prev === slice.tujuan ? null : slice.tujuan))
                          }
                        >
                          <span class="pie-legend-left">
                            <span class="pie-legend-dot" style={{ background: slice.color }} />
                            <span class="pie-legend-name">{slice.tujuan}</span>
                          </span>
                          <span class="pie-legend-right amount">
                            <span class="pie-legend-pct">{slice.pctDisplay}%</span>
                            <span class="pie-legend-count">{slice.trip_count} dinas</span>
                          </span>
                        </button>
                      );
                    }}
                  </For>
                </div>
              </div>
            </Show>
          </div>
        </div>

        {/* Category Breakdown */}
        <div class="doppel-card" style="margin-bottom: 1rem;">
          <div class="doppel-inner">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
              <h2 style="font-size: 0.9375rem; font-weight: 700; color: var(--text-primary); margin: 0;">
                Pengeluaran per kategori
              </h2>
              <span style="font-size: 0.8125rem; color: var(--text-muted);">
                {data()!.categories.length} kategori
              </span>
            </div>

            <Show
              when={data()!.categories.length > 0}
              fallback={
                <p style="font-size: 0.8125rem; color: var(--text-muted); padding: 1rem 0; text-align: center;">
                  Belum ada data pengeluaran yang tercatat.
                </p>
              }
            >
              <div style="display: flex; flex-direction: column; gap: 0.875rem;">
                <For each={data()!.categories}>
                  {(cat, idx) => {
                    const color = COLORS[idx() % COLORS.length];
                    return (
                      <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.8125rem; margin-bottom: 0.375rem;">
                          <div style="display: flex; align-items: center; gap: 0.5rem;">
                            <span style={`width: 6px; height: 6px; border-radius: 9999px; background: ${color};`}></span>
                            <span style="color: var(--text-primary); font-weight: 600;">{cat.category_nama}</span>
                          </div>
                          <div style="display: flex; align-items: center; gap: 0.5rem;">
                            <span class="amount" style="color: var(--text-muted); font-size: var(--text-sm);">
                              {cat.percentage}%
                            </span>
                            <span class="amount" style="color: var(--text-primary); font-weight: 700;">
                              {formatRp(cat.total)}
                            </span>
                          </div>
                        </div>

                        <div class="burn-down-track" style="margin: 0; height: 4px;">
                          <div
                            class="burn-down-fill"
                            style={{
                              width: `${cat.percentage}%`,
                              background: color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        </div>

        {/* Payment Methods Breakdown */}
        <div class="doppel-card">
          <div class="doppel-inner">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
              <h2 style="font-size: 0.9375rem; font-weight: 700; color: var(--text-primary); margin: 0;">
                Metode pembayaran
              </h2>
              <span style="font-size: 0.8125rem; color: var(--text-muted);">
                {data()!.payment_methods.length} metode
              </span>
            </div>

            <Show
              when={data()!.payment_methods.length > 0}
              fallback={
                <p style="font-size: 0.8125rem; color: var(--text-muted); padding: 1rem 0; text-align: center;">
                  Belum ada transaksi pembayaran.
                </p>
              }
            >
              <div style="display: flex; flex-direction: column; gap: 0.875rem;">
                <For each={data()!.payment_methods}>
                  {(pm, idx) => {
                    const color = COLORS[(idx() + 2) % COLORS.length];
                    return (
                      <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.8125rem; margin-bottom: 0.375rem;">
                          <div style="display: flex; align-items: center; gap: 0.5rem;">
                            <span style={`width: 6px; height: 6px; border-radius: 9999px; background: ${color};`}></span>
                            <span style="color: var(--text-primary); font-weight: 600;">{pm.payment_method_nama}</span>
                          </div>
                          <div style="display: flex; align-items: center; gap: 0.5rem;">
                            <span class="amount" style="color: var(--text-muted); font-size: var(--text-sm);">
                              {pm.percentage}%
                            </span>
                            <span class="amount text-emerald" style="font-weight: 700;">
                              {formatRp(pm.total)}
                            </span>
                          </div>
                        </div>

                        <div class="burn-down-track" style="margin: 0; height: 4px;">
                          <div
                            class="burn-down-fill"
                            style={{
                              width: `${pm.percentage}%`,
                              background: color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
};

export default Analytics;
