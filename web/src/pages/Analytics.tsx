import { Component, createResource, createSignal, createMemo, onMount, onCleanup, For, Show } from 'solid-js';
import { A } from '@solidjs/router';
import { getAnalytics, type DestinationStat } from '../api';
import { ArrowLeftIcon, ChevronRightIcon } from '../components/Icons';
import { formatRp } from '../store/privacy';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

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
  const [activeMonth, setActiveMonth] = createSignal<string | null>(null);
  const [data, { refetch }] = createResource(
    () => ({ year: selectedYear() }),
    ({ year }) => getAnalytics(year || undefined)
  );

  const cashflowSeries = createMemo(() => data()?.monthly_cashflow || []);
  const maxCashflowVal = createMemo(() => {
    let max = 1;
    for (const item of cashflowSeries()) {
      if (item.income > max) max = item.income;
      if (item.expense > max) max = item.expense;
    }
    return max;
  });
  const selectedCashflow = createMemo(() => {
    const series = cashflowSeries();
    if (series.length === 0) return null;
    const m = activeMonth();
    return (m ? series.find((s) => s.month === m) : null) || series[series.length - 1];
  });

  const formatMonthShort = (ym: string) => {
    const [y, m] = ym.split('-');
    const idx = parseInt(m, 10) - 1;
    const name = MONTH_NAMES[idx] || m;
    return selectedYear() !== null ? name : `${name} '${y.slice(-2)}`;
  };

  const cityDrillUrl = (tujuan: string) => {
    const params = new URLSearchParams();
    params.set('q', tujuan);
    if (selectedYear() !== null) params.set('year', String(selectedYear()));
    return `/?${params.toString()}`;
  };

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
                  Total uang cair
                </span>
                <span class="amount text-emerald" style="font-size: 1.125rem; font-weight: 800; display: block;">
                  {formatRp(data()!.total_uang_dinas_rp)}
                </span>
              </div>
              <div>
                <span style="font-size: 0.8125rem; color: var(--text-muted); display: block; margin-bottom: 0.25rem;">
                  Total keluar pribadi
                </span>
                <span class="amount text-rose" style="font-size: 1.125rem; font-weight: 800; display: block;">
                  {formatRp(data()!.personal_expenses_rp ?? data()!.total_expenses_rp)}
                </span>
                <Show when={data()!.personal_expenses_rp != null && data()!.total_expenses_rp > data()!.personal_expenses_rp!}>
                  <span style="font-size: 0.8125rem; color: var(--text-muted); display: block; margin-top: 0.25rem;">
                    Termasuk koperasi: {formatRp(data()!.total_expenses_rp)}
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
            <span class="analytics-metric-label">Rata-rata keluar / dinas</span>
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
            <span class="analytics-metric-label">Belanja pribadi harian</span>
            <div class="amount text-amber analytics-metric-val">
              {formatRp(data()!.daily_burn_rate)} <span class="analytics-metric-unit">/hari</span>
            </div>
          </div>

          <div class="analytics-metric-cell">
            <span class="analytics-metric-label">Ditanggung pribadi</span>
            <div class="amount analytics-metric-val">
              {data()!.personal_share_pct}%
            </div>
            <div class="analytics-metric-sub">dari total belanja</div>
          </div>

          <div class="analytics-metric-cell">
            <span class="analytics-metric-label">Total sisa bersih</span>
            <div
              class={'amount analytics-metric-val ' + ((data()!.total_uang_bersih_rp ?? 0) >= 0 ? 'text-emerald' : 'text-rose')}
            >
              {formatRp(data()!.total_uang_bersih_rp ?? 0)}
            </div>
            <div class="analytics-metric-sub">
              {data()!.paid_trips_count ?? 0} dinas cair
              <Show when={(data()!.paid_trips_count ?? 0) > 0 && data()!.average_uang_bersih_trip != null}>
                {' · '}rata-rata {formatRp(data()!.average_uang_bersih_trip!)}
              </Show>
            </div>
          </div>
        </div>

        {/* Monthly Cashflow Trend Chart */}
        <Show when={cashflowSeries().length > 0}>
          <div class="doppel-card" style="margin-bottom: 1rem;">
            <div class="doppel-inner">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; flex-wrap: wrap; gap: 0.5rem;">
                <h2 style="font-size: 0.9375rem; font-weight: 700; color: var(--text-primary); margin: 0;">
                  Tren arus kas bulanan
                </h2>
                <div style="display: flex; align-items: center; gap: 0.875rem; font-size: var(--text-sm); color: var(--text-muted);">
                  <span style="display: inline-flex; align-items: center; gap: 0.375rem;">
                    <span style="width: 8px; height: 8px; border-radius: 2px; background: var(--emerald);" />
                    Masuk
                  </span>
                  <span style="display: inline-flex; align-items: center; gap: 0.375rem;">
                    <span style="width: 8px; height: 8px; border-radius: 2px; background: var(--rose);" />
                    Keluar
                  </span>
                </div>
              </div>

              <Show when={selectedCashflow()}>
                {(sel) => {
                  const net = () => sel().income - sel().expense;
                  return (
                    <div class="cashflow-summary-strip">
                      <span>
                        <strong style="color: var(--text-primary);">{formatMonthShort(sel().month)}</strong>{' '}
                        <span style="color: var(--text-muted);">({sel().trip_count} dinas)</span>
                      </span>
                      <span>
                        Masuk: <strong class="amount text-emerald">{formatRp(sel().income)}</strong>
                      </span>
                      <span>
                        Keluar: <strong class="amount text-rose">{formatRp(sel().expense)}</strong>
                      </span>
                      <span>
                        Bersih:{' '}
                        <strong class={`amount ${net() >= 0 ? 'text-emerald' : 'text-rose'}`}>
                          {formatRp(net())}
                        </strong>
                      </span>
                    </div>
                  );
                }}
              </Show>

              <div class="cashflow-chart-wrap">
                {(() => {
                  const series = cashflowSeries();
                  const colW = 48;
                  const chartW = Math.max(320, series.length * colW + 16);
                  const chartH = 128;
                  const maxH = 96;
                  const maxVal = maxCashflowVal();
                  return (
                    <svg
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      style={`width: 100%; min-width: ${Math.min(chartW, 420)}px; height: 140px; display: block;`}
                      role="img"
                      aria-label="Grafik tren arus kas bulanan"
                    >
                      <line x1="0" y1={maxH + 6} x2={chartW} y2={maxH + 6} stroke="var(--border-subtle)" stroke-width="1" />
                      <For each={series}>
                        {(item, i) => {
                          const x = 8 + i() * colW;
                          const incH = item.income > 0 ? Math.max(4, Math.round((item.income / maxVal) * maxH)) : 0;
                          const expH = item.expense > 0 ? Math.max(4, Math.round((item.expense / maxVal) * maxH)) : 0;
                          const isSelected = () => selectedCashflow()?.month === item.month;
                          return (
                            <g
                              style="cursor: pointer;"
                              onMouseEnter={() => setActiveMonth(item.month)}
                              onClick={() => setActiveMonth(item.month)}
                            >
                              <rect
                                x={x}
                                y={0}
                                width={colW - 4}
                                height={chartH}
                                rx="6"
                                fill={isSelected() ? 'var(--accent-tint)' : 'transparent'}
                              />
                              <rect
                                x={x + 8}
                                y={maxH + 6 - incH}
                                width="12"
                                height={incH}
                                rx="3"
                                fill="var(--emerald)"
                              />
                              <rect
                                x={x + 24}
                                y={maxH + 6 - expH}
                                width="12"
                                height={expH}
                                rx="3"
                                fill="var(--rose)"
                                opacity="0.85"
                              />
                              <text
                                x={x + 22}
                                y={maxH + 22}
                                text-anchor="middle"
                                font-size="10"
                                font-weight={isSelected() ? '700' : '500'}
                                fill={isSelected() ? 'var(--text-primary)' : 'var(--text-muted)'}
                              >
                                {formatMonthShort(item.month)}
                              </text>
                            </g>
                          );
                        }}
                      </For>
                    </svg>
                  );
                })()}
              </div>
            </div>
          </div>
        </Show>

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
                        <div class="pie-legend-row-wrap">
                          <button
                            type="button"
                            class={`pie-legend-row ${isActive() ? 'active' : ''}`}
                            style="flex: 1;"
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
                          <Show when={slice.tujuan !== 'Lainnya'}>
                            <A
                              href={cityDrillUrl(slice.tujuan)}
                              class="pie-legend-drill"
                              title={`Lihat perjalanan ke ${slice.tujuan}`}
                              aria-label={`Lihat perjalanan ke ${slice.tujuan}`}
                            >
                              <ChevronRightIcon size={14} />
                            </A>
                          </Show>
                        </div>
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
