package handler

import (
	"database/sql"
	"net/http"
	"strconv"
	"time"

	"github.com/maulana/perjadin-personal/internal/auth"
)

type CategorySpending struct {
	CategoryID   string `json:"category_id"`
	CategoryNama string `json:"category_nama"`
	Total        int64  `json:"total"`
	Percentage   int    `json:"percentage"`
}

type PaymentMethodSpending struct {
	PaymentMethodID   string `json:"payment_method_id"`
	PaymentMethodNama string `json:"payment_method_nama"`
	Total             int64  `json:"total"`
	Percentage        int    `json:"percentage"`
}

type DestinationStat struct {
	Tujuan     string `json:"tujuan"`
	TripCount  int    `json:"trip_count"`
	Percentage int    `json:"percentage"`
}

type MonthlyCashflowStat struct {
	Month     string `json:"month"`
	Income    int64  `json:"income"`
	Expense   int64  `json:"expense"`
	TripCount int    `json:"trip_count"`
}

type AnalyticsData struct {
	TotalExpensesRp      int64                   `json:"total_expenses_rp"`
	PersonalExpensesRp   int64                   `json:"personal_expenses_rp"`
	TotalUangDinasRp     int64                   `json:"total_uang_dinas_rp"`
	TotalUangBersihRp    int64                   `json:"total_uang_bersih_rp"`
	PaidTripsCount       int                     `json:"paid_trips_count"`
	AverageUangBersih    int64                   `json:"average_uang_bersih_trip"`
	AverageExpenseTrip   int64                   `json:"average_expense_trip"`
	TotalDays            int                     `json:"total_days"`
	TotalTrips           int                     `json:"total_trips"`
	DailyBurnRate        int64                   `json:"daily_burn_rate"`
	PersonalSharePct     int                     `json:"personal_share_pct"`
	BudgetRealizationPct int                     `json:"budget_realization_pct"`
	Categories           []CategorySpending      `json:"categories"`
	PaymentMethods       []PaymentMethodSpending `json:"payment_methods"`
	Destinations         []DestinationStat       `json:"destinations"`
	MonthlyCashflow      []MonthlyCashflowStat   `json:"monthly_cashflow"`
	AvailableYears       []int                   `json:"available_years"`
}

func GetAnalytics(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID := auth.UserIDFromContext(r.Context())

		wsID, err := ResolveWorkspaceID(r, db, userID)
		if err != nil {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": err.Error()})
			return
		}

		year, _ := strconv.Atoi(r.URL.Query().Get("year"))
		if year < 1900 || year > 2100 {
			year = 0
		}

		var startDate, endDate interface{}
		if year > 0 {
			startDate = time.Date(year, 1, 1, 0, 0, 0, 0, time.UTC)
			endDate = time.Date(year+1, 1, 1, 0, 0, 0, 0, time.UTC)
		}

		data := AnalyticsData{
			Categories:      []CategorySpending{},
			PaymentMethods:  []PaymentMethodSpending{},
			Destinations:    []DestinationStat{},
			MonthlyCashflow: []MonthlyCashflowStat{},
			AvailableYears:  []int{},
		}

		// 0. Available years in this workspace
		yRows, err := db.Query(`
			SELECT DISTINCT EXTRACT(YEAR FROM t.tanggal_mulai)::int AS y
			FROM trips t
			WHERE t.workspace_id = $1
			ORDER BY y DESC
		`, wsID)
		if err == nil {
			defer yRows.Close()
			for yRows.Next() {
				var y int
				if err := yRows.Scan(&y); err == nil {
					data.AvailableYears = append(data.AvailableYears, y)
				}
			}
		}

		// 1. Consolidated scalar metrics in a single query
		var tripCount, paidTripsCount int
		var personalExpense, paidPersonalExpense, lunasUangDinas, lunasExpenses int64
		if err := db.QueryRow(`
			WITH filtered_trips AS (
				SELECT id, status, uang_dinas, tanggal_mulai, tanggal_selesai
				FROM trips
				WHERE workspace_id = $1
					AND ($2::date IS NULL OR (tanggal_mulai >= $2::date AND tanggal_mulai < $3::date))
			),
			trip_stats AS (
				SELECT
					COUNT(*)::int AS total_trips,
					COUNT(*) FILTER (WHERE uang_dinas IS NOT NULL)::int AS paid_trips_count,
					COALESCE(SUM(GREATEST(1, (tanggal_selesai - tanggal_mulai) + 1)), 0)::int AS total_days,
					COALESCE(SUM(uang_dinas) FILTER (WHERE uang_dinas IS NOT NULL), 0) AS total_uang_dinas,
					COALESCE(SUM(uang_dinas) FILTER (WHERE status = 'lunas' AND uang_dinas IS NOT NULL), 0) AS lunas_uang_dinas
				FROM filtered_trips
			),
			exp_stats AS (
				SELECT
					COALESCE(SUM(e.jumlah), 0) AS total_expenses,
					COALESCE(SUM(e.jumlah) FILTER (WHERE COALESCE(pm.billing_type, 'personal') != 'koperasi'), 0) AS personal_expenses,
					COALESCE(SUM(e.jumlah) FILTER (WHERE t.uang_dinas IS NOT NULL AND COALESCE(pm.billing_type, 'personal') != 'koperasi'), 0) AS paid_personal_expenses,
					COALESCE(SUM(e.jumlah) FILTER (WHERE t.status = 'lunas' AND COALESCE(pm.billing_type, 'personal') != 'koperasi'), 0) AS lunas_expenses
				FROM expenses e
				JOIN filtered_trips t ON e.trip_id = t.id
				LEFT JOIN payment_methods pm ON e.payment_method_id = pm.id
			)
			SELECT
				ts.total_trips, ts.paid_trips_count, ts.total_days, ts.total_uang_dinas, ts.lunas_uang_dinas,
				es.total_expenses, es.personal_expenses, es.paid_personal_expenses, es.lunas_expenses
			FROM trip_stats ts, exp_stats es
		`, wsID, startDate, endDate).Scan(
			&tripCount, &paidTripsCount, &data.TotalDays, &data.TotalUangDinasRp, &lunasUangDinas,
			&data.TotalExpensesRp, &personalExpense, &paidPersonalExpense, &lunasExpenses,
		); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		data.TotalTrips = tripCount
		data.PersonalExpensesRp = personalExpense
		data.PaidTripsCount = paidTripsCount
		data.TotalUangBersihRp = data.TotalUangDinasRp - paidPersonalExpense
		if paidTripsCount > 0 {
			data.AverageUangBersih = data.TotalUangBersihRp / int64(paidTripsCount)
		}
		if tripCount > 0 {
			data.AverageExpenseTrip = personalExpense / int64(tripCount)
		}
		if data.TotalDays > 0 {
			data.DailyBurnRate = personalExpense / int64(data.TotalDays)
		}
		if data.TotalExpensesRp > 0 {
			data.PersonalSharePct = int((personalExpense * 100) / data.TotalExpensesRp)
		}
		if lunasUangDinas > 0 {
			data.BudgetRealizationPct = int((lunasExpenses * 100) / lunasUangDinas)
		}

		// 2. Category & payment method breakdowns in a single query
		bdRows, err := db.Query(`
			WITH filtered_expenses AS (
				SELECT e.category_id, e.payment_method_id, e.jumlah
				FROM expenses e
				JOIN trips t ON e.trip_id = t.id
				WHERE t.workspace_id = $1
					AND ($2::date IS NULL OR (t.tanggal_mulai >= $2::date AND t.tanggal_mulai < $3::date))
			)
			SELECT 'cat' AS kind, c.id, c.nama, COALESCE(SUM(fe.jumlah), 0) AS total
			FROM filtered_expenses fe
			JOIN categories c ON fe.category_id = c.id
			GROUP BY c.id, c.nama
			UNION ALL
			SELECT 'pm' AS kind, p.id, p.nama, COALESCE(SUM(fe.jumlah), 0) AS total
			FROM filtered_expenses fe
			JOIN payment_methods p ON fe.payment_method_id = p.id
			GROUP BY p.id, p.nama
			ORDER BY kind ASC, total DESC
		`, wsID, startDate, endDate)
		if err == nil {
			defer bdRows.Close()
			for bdRows.Next() {
				var kind, id, nama string
				var total int64
				if err := bdRows.Scan(&kind, &id, &nama, &total); err == nil {
					pct := 0
					if data.TotalExpensesRp > 0 {
						pct = int((total * 100) / data.TotalExpensesRp)
					}
					if kind == "cat" {
						data.Categories = append(data.Categories, CategorySpending{
							CategoryID:   id,
							CategoryNama: nama,
							Total:        total,
							Percentage:   pct,
						})
					} else {
						data.PaymentMethods = append(data.PaymentMethods, PaymentMethodSpending{
							PaymentMethodID:   id,
							PaymentMethodNama: nama,
							Total:             total,
							Percentage:        pct,
						})
					}
				}
			}
		}

		// 3. Visited cities / destinations breakdown
		destRows, err := db.Query(`
			SELECT COALESCE(NULLIF(TRIM(tujuan), ''), 'Lainnya') AS tujuan_clean, COUNT(*)::int AS trip_count
			FROM trips
			WHERE workspace_id = $1
				AND ($2::date IS NULL OR (tanggal_mulai >= $2::date AND tanggal_mulai < $3::date))
			GROUP BY tujuan_clean
			ORDER BY trip_count DESC, tujuan_clean ASC
		`, wsID, startDate, endDate)
		if err == nil {
			defer destRows.Close()
			for destRows.Next() {
				var tujuan string
				var cnt int
				if err := destRows.Scan(&tujuan, &cnt); err == nil {
					pct := 0
					if data.TotalTrips > 0 {
						pct = (cnt * 100) / data.TotalTrips
					}
					data.Destinations = append(data.Destinations, DestinationStat{
						Tujuan:     tujuan,
						TripCount:  cnt,
						Percentage: pct,
					})
				}
			}
		}

		// 4. Monthly cashflow trend (income vs personal expense per trip month)
		mcRows, err := db.Query(`
			WITH filtered_trips AS (
				SELECT id, uang_dinas, TO_CHAR(date_trunc('month', tanggal_mulai), 'YYYY-MM') AS month_key
				FROM trips
				WHERE workspace_id = $1
					AND ($2::date IS NULL OR (tanggal_mulai >= $2::date AND tanggal_mulai < $3::date))
			),
			trip_monthly AS (
				SELECT
					month_key,
					COUNT(*)::int AS trip_count,
					COALESCE(SUM(uang_dinas) FILTER (WHERE uang_dinas IS NOT NULL), 0) AS income
				FROM filtered_trips
				GROUP BY month_key
			),
			exp_monthly AS (
				SELECT
					ft.month_key,
					COALESCE(SUM(e.jumlah) FILTER (WHERE COALESCE(pm.billing_type, 'personal') != 'koperasi'), 0) AS expense
				FROM expenses e
				JOIN filtered_trips ft ON e.trip_id = ft.id
				LEFT JOIN payment_methods pm ON e.payment_method_id = pm.id
				GROUP BY ft.month_key
			)
			SELECT
				tm.month_key,
				tm.income,
				COALESCE(em.expense, 0) AS expense,
				tm.trip_count
			FROM trip_monthly tm
			LEFT JOIN exp_monthly em ON em.month_key = tm.month_key
			ORDER BY tm.month_key ASC
		`, wsID, startDate, endDate)
		if err == nil {
			defer mcRows.Close()
			for mcRows.Next() {
				var mc MonthlyCashflowStat
				if err := mcRows.Scan(&mc.Month, &mc.Income, &mc.Expense, &mc.TripCount); err == nil {
					data.MonthlyCashflow = append(data.MonthlyCashflow, mc)
				}
			}
		}

		writeJSON(w, http.StatusOK, map[string]interface{}{"data": data})
	}
}
