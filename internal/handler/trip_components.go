package handler

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"strings"

	"github.com/lib/pq"
	"github.com/maulana/perjadin-personal/internal/auth"
	"github.com/maulana/perjadin-personal/internal/model"
	"github.com/maulana/perjadin-personal/internal/parser"
)

type EstimateResponse struct {
	Components            []model.TripComponent `json:"components"`
	EstimasiMasukRekening int64                 `json:"estimasi_masuk_rekening"`
	TotalSPB              int64                 `json:"total_spb"`
	SourceSummary         string                `json:"source_summary"`
	HistoryCount          int                   `json:"history_count"`
	MatchedSBM            *model.SBMRate        `json:"matched_sbm,omitempty"`
}

func findMatchingSBM(db *sql.DB, tujuan string) *model.SBMRate {
	dest := strings.ToLower(strings.TrimSpace(tujuan))
	if dest == "" {
		return nil
	}
	rows, err := db.Query(`
		SELECT id, provinsi, ibukota, kota, uang_harian,
			COALESCE(uang_harian_fullboard, 130000),
			COALESCE(uang_harian_dalam_kota, 150000),
			COALESCE(uang_transport, 0)
		FROM sbm_rates
		ORDER BY provinsi ASC
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	for rows.Next() {
		var r model.SBMRate
		if err := rows.Scan(&r.ID, &r.Provinsi, &r.Ibukota, pq.Array(&r.Kota), &r.UangHarian, &r.UangHarianFullboard, &r.UangHarianDalamKota, &r.UangTransport); err != nil {
			continue
		}
		if strings.Contains(dest, strings.ToLower(r.Provinsi)) ||
			(r.Ibukota != "" && strings.Contains(dest, strings.ToLower(r.Ibukota))) {
			return &r
		}
		for _, k := range r.Kota {
			if k != "" && strings.Contains(dest, strings.ToLower(k)) {
				return &r
			}
		}
	}
	return nil
}

func medianInt64(vals []int64) int64 {
	if len(vals) == 0 {
		return 0
	}
	sorted := make([]int64, len(vals))
	copy(sorted, vals)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i] < sorted[j] })
	mid := len(sorted) / 2
	if len(sorted)%2 == 0 {
		return (sorted[mid-1] + sorted[mid]) / 2
	}
	return sorted[mid]
}

func EstimateTripBudget(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID := auth.UserIDFromContext(r.Context())
		wsID, err := ResolveWorkspaceID(r, db, userID)
		if err != nil {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": err.Error()})
			return
		}

		tujuan := strings.TrimSpace(r.URL.Query().Get("tujuan"))
		days, _ := strconv.Atoi(r.URL.Query().Get("days"))
		if days <= 0 {
			days = 1
		}
		jenisDinas := strings.TrimSpace(r.URL.Query().Get("jenis_dinas"))
		if !model.ValidJenisDinas[jenisDinas] {
			jenisDinas = model.JenisDinasBiasa
		}

		matchedSBM := findMatchingSBM(db, tujuan)

		// Extract primary city before comma for history matching
		primaryCity := tujuan
		if idx := strings.Index(tujuan, ","); idx != -1 {
			primaryCity = strings.TrimSpace(tujuan[:idx])
		}

		var histTaksi []int64
		var histUangHarianPerDay []int64
		historyCount := 0

		if primaryCity != "" {
			provPattern := ""
			if matchedSBM != nil {
				provPattern = matchedSBM.Provinsi
			}
			rows, qErr := db.Query(`
				SELECT t.id, t.jenis_dinas,
					GREATEST(1, (t.tanggal_selesai - t.tanggal_mulai) + 1) AS trip_days,
					COALESCE(t.estimasi_transport, 0) AS est_transport,
					COALESCE((SELECT SUM(tc.total_amount) FROM trip_components tc WHERE tc.trip_id = t.id AND tc.component_type = 'taksi_riil'), 0) AS comp_taksi,
					COALESCE((SELECT SUM(tc.total_amount) FROM trip_components tc WHERE tc.trip_id = t.id AND tc.component_type IN ('uang_harian', 'uang_rapat')), 0) AS comp_harian
				FROM trips t
				WHERE t.workspace_id = $1
					AND (t.tujuan ILIKE '%' || $2 || '%' OR ($3 <> '' AND t.tujuan ILIKE '%' || $3 || '%'))
				ORDER BY (t.jenis_dinas = $4) DESC, t.tanggal_mulai DESC
				LIMIT 10
			`, wsID, primaryCity, provPattern, jenisDinas)
			if qErr == nil {
				defer rows.Close()
				for rows.Next() {
					var id, jd string
					var tDays int
					var estTransport, compTaksi, compHarian int64
					if err := rows.Scan(&id, &jd, &tDays, &estTransport, &compTaksi, &compHarian); err == nil {
						historyCount++
						taksiVal := compTaksi
						if taksiVal == 0 && estTransport > 0 {
							taksiVal = estTransport
						}
						if taksiVal > 0 {
							histTaksi = append(histTaksi, taksiVal)
						}
						if jd == jenisDinas && compHarian > 0 && tDays > 0 {
							histUangHarianPerDay = append(histUangHarianPerDay, compHarian/int64(tDays))
						}
					}
				}
			}
		}

		resp := EstimateResponse{
			Components:   []model.TripComponent{},
			HistoryCount: historyCount,
			MatchedSBM:   matchedSBM,
		}

		var dailyRate, fullboardRate, dalamKotaRate, sbmTransport int64
		if matchedSBM != nil {
			dailyRate = matchedSBM.UangHarian
			fullboardRate = matchedSBM.UangHarianFullboard
			dalamKotaRate = matchedSBM.UangHarianDalamKota
			sbmTransport = matchedSBM.UangTransport
		} else if len(histUangHarianPerDay) > 0 {
			dailyRate = medianInt64(histUangHarianPerDay)
		}

		sortOrder := 0
		addComp := func(cType, label string, qty int, unit int64, source string) {
			total := int64(qty) * unit
			if total <= 0 {
				return
			}
			resp.Components = append(resp.Components, model.TripComponent{
				ComponentType: cType,
				Label:         label,
				Qty:           qty,
				UnitAmount:    unit,
				TotalAmount:   total,
				PayoutTarget:  model.PayoutRekeningSaya,
				Source:        source,
				SortOrder:     sortOrder,
			})
			sortOrder++
			resp.TotalSPB += total
			resp.EstimasiMasukRekening += total
		}

		harianSource := model.SourceAutoSBM
		if matchedSBM == nil && len(histUangHarianPerDay) > 0 {
			harianSource = model.SourceAutoHistory
		}

		switch jenisDinas {
		case model.JenisDinasFullboard:
			if days >= 2 {
				if dailyRate > 0 {
					addComp(model.ComponentUangHarian, "Uang Harian (1 hari)", 1, dailyRate, harianSource)
				}
				if fullboardRate > 0 {
					addComp(model.ComponentUangRapat, fmt.Sprintf("Uang Saku Fullboard (%d hari)", days-1), days-1, fullboardRate, model.SourceAutoSBM)
				}
			} else if fullboardRate > 0 {
				addComp(model.ComponentUangRapat, "Uang Saku Fullboard (1 hari)", 1, fullboardRate, model.SourceAutoSBM)
			}
		case model.JenisDinasDalamKota:
			if dalamKotaRate > 0 {
				addComp(model.ComponentUangHarian, fmt.Sprintf("Uang Harian Dalam Kota (%d hari)", days), days, dalamKotaRate, model.SourceAutoSBM)
			} else if dailyRate > 0 {
				addComp(model.ComponentUangHarian, fmt.Sprintf("Uang Harian Dalam Kota (%d hari)", days), days, dailyRate, harianSource)
			}
		default:
			if dailyRate > 0 {
				addComp(model.ComponentUangHarian, fmt.Sprintf("Uang Harian (%d hari)", days), days, dailyRate, harianSource)
			}
		}

		// Taksi / Pengeluaran Riil
		histTaksiMedian := medianInt64(histTaksi)
		if histTaksiMedian > 0 {
			addComp(model.ComponentTaksiRiil, "Pengeluaran Riil (Taksi)", 1, histTaksiMedian, model.SourceAutoHistory)
		} else if sbmTransport > 0 && jenisDinas != model.JenisDinasDalamKota {
			addComp(model.ComponentTaksiRiil, "Pengeluaran Riil (Taksi)", 1, sbmTransport, model.SourceAutoSBM)
		}

		if historyCount > 0 && matchedSBM != nil {
			resp.SourceSummary = fmt.Sprintf("Estimasi dari %d dinas %s + SBM %s", historyCount, primaryCity, matchedSBM.Provinsi)
		} else if historyCount > 0 {
			resp.SourceSummary = fmt.Sprintf("Estimasi dari %d dinas %s", historyCount, primaryCity)
		} else if matchedSBM != nil {
			resp.SourceSummary = fmt.Sprintf("Tarif SBM %s", matchedSBM.Provinsi)
		} else {
			resp.SourceSummary = "Belum ada data SBM/histori untuk lokasi ini"
		}

		writeJSON(w, http.StatusOK, map[string]interface{}{"data": resp})
	}
}

func ParseMonitaHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
		var body struct {
			Text string `json:"text"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.Text) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "field text required"})
			return
		}

		knownLocs := getKnownLocations(db)
		res := parser.ParseMonitaText(body.Text, knownLocs)
		writeJSON(w, http.StatusOK, map[string]interface{}{"data": res})
	}
}

func fetchTripComponents(db *sql.DB, tripID string) ([]model.TripComponent, error) {
	rows, err := db.Query(`
		SELECT id, trip_id, component_type, label, qty, unit_amount, total_amount, payout_target, source, sort_order, created_at, updated_at
		FROM trip_components
		WHERE trip_id = $1
		ORDER BY sort_order ASC, created_at ASC
	`, tripID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []model.TripComponent{}
	for rows.Next() {
		var c model.TripComponent
		if err := rows.Scan(&c.ID, &c.TripID, &c.ComponentType, &c.Label, &c.Qty, &c.UnitAmount, &c.TotalAmount, &c.PayoutTarget, &c.Source, &c.SortOrder, &c.CreatedAt, &c.UpdatedAt); err != nil {
			return nil, err
		}
		list = append(list, c)
	}
	return list, nil
}

func GetTripComponents(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID := auth.UserIDFromContext(r.Context())
		role := auth.RoleFromContext(r.Context())
		tripID := r.PathValue("id")

		canAccess, _, err := canAccessTrip(db, tripID, userID, role)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		if !canAccess {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
			return
		}

		list, err := fetchTripComponents(db, tripID)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{"data": list})
	}
}

func validateAndNormalizeComponents(comps []model.TripComponent) ([]model.TripComponent, int64, int64, int64, error) {
	normalized := make([]model.TripComponent, 0, len(comps))
	var estimasiMasukRekening, taksiTotal, totalSPB int64

	for i, c := range comps {
		if !model.ValidComponentTypes[c.ComponentType] {
			return nil, 0, 0, 0, fmt.Errorf("component_type tidak valid: %s", c.ComponentType)
		}
		if c.PayoutTarget == "" {
			c.PayoutTarget = model.PayoutRekeningSaya
		}
		if !model.ValidPayoutTargets[c.PayoutTarget] {
			return nil, 0, 0, 0, fmt.Errorf("payout_target tidak valid: %s", c.PayoutTarget)
		}
		if c.Source == "" {
			c.Source = model.SourceManual
		}
		if !model.ValidComponentSources[c.Source] {
			return nil, 0, 0, 0, fmt.Errorf("source tidak valid: %s", c.Source)
		}
		if c.Qty <= 0 {
			c.Qty = 1
		}
		if c.UnitAmount < 0 || c.TotalAmount < 0 {
			return nil, 0, 0, 0, fmt.Errorf("nominal komponen harus >= 0")
		}
		if c.TotalAmount == 0 && c.UnitAmount > 0 {
			c.TotalAmount = int64(c.Qty) * c.UnitAmount
		} else if c.UnitAmount == 0 && c.TotalAmount > 0 {
			c.UnitAmount = c.TotalAmount / int64(c.Qty)
		}
		c.Label = strings.TrimSpace(c.Label)
		if c.Label == "" {
			c.Label = c.ComponentType
		}
		c.SortOrder = i

		totalSPB += c.TotalAmount
		if c.PayoutTarget == model.PayoutRekeningSaya {
			estimasiMasukRekening += c.TotalAmount
		}
		if c.ComponentType == model.ComponentTaksiRiil {
			taksiTotal += c.TotalAmount
		}
		normalized = append(normalized, c)
	}
	return normalized, estimasiMasukRekening, taksiTotal, totalSPB, nil
}

func saveTripComponentsTx(tx *sql.Tx, tripID string, comps []model.TripComponent) error {
	if _, err := tx.Exec(`DELETE FROM trip_components WHERE trip_id = $1`, tripID); err != nil {
		return err
	}
	for _, c := range comps {
		if _, err := tx.Exec(`
			INSERT INTO trip_components (trip_id, component_type, label, qty, unit_amount, total_amount, payout_target, source, sort_order)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		`, tripID, c.ComponentType, c.Label, c.Qty, c.UnitAmount, c.TotalAmount, c.PayoutTarget, c.Source, c.SortOrder); err != nil {
			return err
		}
	}
	return nil
}

func PutTripComponents(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID := auth.UserIDFromContext(r.Context())
		role := auth.RoleFromContext(r.Context())
		tripID := r.PathValue("id")

		canAccess, _, err := canAccessTrip(db, tripID, userID, role)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		if !canAccess {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
			return
		}

		var input struct {
			Components []model.TripComponent `json:"components"`
			JenisDinas *string               `json:"jenis_dinas"`
			NomorST    *string               `json:"nomor_st"`
			NomorSPD   *string               `json:"nomor_spd"`
			NomorSPB   *string               `json:"nomor_spb"`
			KodeAkun   *string               `json:"kode_akun"`
		}
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
			return
		}

		if input.JenisDinas != nil && !model.ValidJenisDinas[*input.JenisDinas] {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "jenis_dinas tidak valid"})
			return
		}

		normalized, estimasiMasukRekening, taksiTotal, totalSPB, err := validateAndNormalizeComponents(input.Components)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}

		tx, err := db.Begin()
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		defer tx.Rollback()

		if err := saveTripComponentsTx(tx, tripID, normalized); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		var nominalMonitaArg interface{}
		if len(normalized) > 0 {
			nominalMonitaArg = estimasiMasukRekening
		}
		var taksiArg interface{}
		if taksiTotal > 0 {
			taksiArg = taksiTotal
		}

		if _, err := tx.Exec(`
			UPDATE trips
			SET nominal_monita = $1,
				estimasi_transport = $2,
				jenis_dinas = COALESCE($3, jenis_dinas),
				nomor_st = COALESCE($4, nomor_st),
				nomor_spd = COALESCE($5, nomor_spd),
				nomor_spb = COALESCE($6, nomor_spb),
				kode_akun = COALESCE($7, kode_akun),
				updated_at = now()
			WHERE id = $8
		`, nominalMonitaArg, taksiArg, input.JenisDinas, input.NomorST, input.NomorSPD, input.NomorSPB, input.KodeAkun, tripID); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		if err := tx.Commit(); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		saved, err := fetchTripComponents(db, tripID)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		writeJSON(w, http.StatusOK, map[string]interface{}{
			"data": map[string]interface{}{
				"components":              saved,
				"estimasi_masuk_rekening": estimasiMasukRekening,
				"total_spb":               totalSPB,
			},
		})
	}
}
