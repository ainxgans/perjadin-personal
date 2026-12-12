package handler

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/maulana/perjadin-personal/internal/auth"
	"github.com/maulana/perjadin-personal/internal/model"
	"github.com/maulana/perjadin-personal/internal/storage"
)

type nullableInt64 struct {
	Set   bool
	Value *int64
}

func (n *nullableInt64) UnmarshalJSON(data []byte) error {
	n.Set = true
	if string(data) == "null" {
		n.Value = nil
		return nil
	}
	var v int64
	if err := json.Unmarshal(data, &v); err != nil {
		return err
	}
	n.Value = &v
	return nil
}

type nullableString struct {
	Set   bool
	Value *string
}

func (n *nullableString) UnmarshalJSON(data []byte) error {
	n.Set = true
	if string(data) == "null" {
		n.Value = nil
		return nil
	}
	var v string
	if err := json.Unmarshal(data, &v); err != nil {
		return err
	}
	n.Value = &v
	return nil
}

type tripResponse struct {
	ID                 string    `json:"id"`
	WorkspaceID        string    `json:"workspace_id"`
	Nama               string    `json:"nama"`
	Tujuan             string    `json:"tujuan"`
	LokasiAcara        string    `json:"lokasi_acara"`
	TanggalMulai       string    `json:"tanggal_mulai"`
	TanggalSelesai     string    `json:"tanggal_selesai"`
	Status             string    `json:"status"`
	JenisDinas         string    `json:"jenis_dinas"`
	NomorST            string    `json:"nomor_st"`
	NomorSPD           string    `json:"nomor_spd"`
	NomorSPB           string    `json:"nomor_spb"`
	KodeAkun           string    `json:"kode_akun"`
	UangDinas          *int64    `json:"uang_dinas"`
	NominalMonita      *int64    `json:"nominal_monita"`
	TotalSPB           int64     `json:"total_spb"`
	EstimasiTransport  *int64    `json:"estimasi_transport,omitempty"`
	DokumenURL         *string   `json:"dokumen_url,omitempty"`
	DokumenNama        *string   `json:"dokumen_nama,omitempty"`
	TanggalDibayar     *string   `json:"tanggal_dibayar"`
	Catatan            string    `json:"catatan"`
	LinkMonita         string    `json:"link_monita"`
	SettlementNote     string    `json:"settlement_note"`
	TotalPengeluaran   int64     `json:"total_pengeluaran"`
	PengeluaranPribadi int64     `json:"pengeluaran_pribadi"`
	TalanganKoperasi   int64     `json:"talangan_koperasi"`
	TalanganCount      int       `json:"talangan_count"`
	Saldo              int64     `json:"saldo"`
	UangBersih         *int64    `json:"uang_bersih"`
	IsOwner            bool      `json:"is_owner"`
	OwnerName          string    `json:"owner_name"`
	CollaboratorsCount int       `json:"collaborators_count"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

func tripToResponse(t model.Trip, totalExpense, pengeluaranPribadi, talanganKoperasi, totalSPB int64, isOwner bool, ownerName string, collabsCount int) tripResponse {
	var dibayarStr *string
	if t.TanggalDibayar != nil {
		s := t.TanggalDibayar.Format("2006-01-02")
		dibayarStr = &s
	}
	var uangDinas int64
	var uangBersih *int64
	if t.UangDinas != nil {
		uangDinas = *t.UangDinas
		bersih := uangDinas - pengeluaranPribadi
		uangBersih = &bersih
	}
	effectiveStatus := t.Status
	if effectiveStatus == "" {
		effectiveStatus = model.StatusBerlangsung
	}
	today := time.Now().In(time.FixedZone("WIB", 7*3600)).Format("2006-01-02")
	if effectiveStatus == model.StatusBerlangsung && t.TanggalSelesai.Format("2006-01-02") < today {
		effectiveStatus = model.StatusSelesai
	}
	jenisDinas := t.JenisDinas
	if jenisDinas == "" {
		jenisDinas = model.JenisDinasBiasa
	}
	return tripResponse{
		ID:                 t.ID,
		WorkspaceID:        t.WorkspaceID,
		Nama:               t.Nama,
		Tujuan:             t.Tujuan,
		LokasiAcara:        t.LokasiAcara,
		TanggalMulai:       t.TanggalMulai.Format("2006-01-02"),
		TanggalSelesai:     t.TanggalSelesai.Format("2006-01-02"),
		Status:             effectiveStatus,
		JenisDinas:         jenisDinas,
		NomorST:            t.NomorST,
		NomorSPD:           t.NomorSPD,
		NomorSPB:           t.NomorSPB,
		KodeAkun:           t.KodeAkun,
		UangDinas:          t.UangDinas,
		NominalMonita:      t.NominalMonita,
		TotalSPB:           totalSPB,
		EstimasiTransport:  t.EstimasiTransport,
		DokumenURL:         t.DokumenURL,
		DokumenNama:        t.DokumenNama,
		TanggalDibayar:     dibayarStr,
		Catatan:            t.Catatan,
		LinkMonita:         t.LinkMonita,
		SettlementNote:     t.SettlementNote,
		TotalPengeluaran:   totalExpense,
		PengeluaranPribadi: pengeluaranPribadi,
		TalanganKoperasi:   talanganKoperasi,
		// Uang dinas yang masuk rekening sudah bersih (sudah dipotong biaya koperasi),
		// sehingga saldo sisa hanya dikurangi pengeluaran pribadi/non-koperasi.
		Saldo:              uangDinas - pengeluaranPribadi,
		UangBersih:         uangBersih,
		IsOwner:            isOwner,
		OwnerName:          ownerName,
		CollaboratorsCount: collabsCount,
		CreatedAt:          t.CreatedAt,
		UpdatedAt:          t.UpdatedAt,
	}
}

const tripSelectCols = `t.id, t.workspace_id, t.nama, t.tujuan, COALESCE(t.lokasi_acara, ''), t.tanggal_mulai, t.tanggal_selesai,
	COALESCE(t.status, 'berlangsung'), COALESCE(t.jenis_dinas, 'biasa'), COALESCE(t.nomor_st, ''), COALESCE(t.nomor_spd, ''), COALESCE(t.nomor_spb, ''), COALESCE(t.kode_akun, ''),
	t.uang_dinas, t.nominal_monita, t.tanggal_dibayar,
	COALESCE(t.catatan, ''), COALESCE(t.link_monita, ''), COALESCE(t.settlement_note, ''),
	t.estimasi_transport, t.dokumen_url, t.dokumen_nama, t.created_at, t.updated_at`

const tripInsertCols = `id, workspace_id, nama, tujuan, COALESCE(lokasi_acara, ''), tanggal_mulai, tanggal_selesai,
	COALESCE(status, 'berlangsung'), COALESCE(jenis_dinas, 'biasa'), COALESCE(nomor_st, ''), COALESCE(nomor_spd, ''), COALESCE(nomor_spb, ''), COALESCE(kode_akun, ''),
	uang_dinas, nominal_monita, tanggal_dibayar,
	COALESCE(catatan, ''), COALESCE(link_monita, ''), COALESCE(settlement_note, ''),
	estimasi_transport, dokumen_url, dokumen_nama, created_at, updated_at`

func canAccessTrip(db *sql.DB, tripID, userID, role string) (canAccess bool, isOwner bool, err error) {
	if db == nil {
		return false, false, sql.ErrConnDone
	}
	var tripOwnerID, wsRole string
	err = db.QueryRow(`
		SELECT t.user_id, COALESCE(wm.role, '')
		FROM trips t
		LEFT JOIN workspace_members wm ON wm.workspace_id = t.workspace_id AND wm.user_id = $2
		WHERE t.id = $1
	`, tripID, userID).Scan(&tripOwnerID, &wsRole)
	if err == sql.ErrNoRows {
		return false, false, nil
	}
	if err != nil {
		return false, false, err
	}

	if role == "admin" || tripOwnerID == userID {
		return true, true, nil
	}
	if wsRole == "" {
		return false, false, nil
	}
	return true, wsRole == "owner", nil
}

func ListTrips(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID := auth.UserIDFromContext(r.Context())

		wsID, err := ResolveWorkspaceID(r, db, userID)
		if err != nil {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": err.Error()})
			return
		}

		rows, err := db.Query(`
			SELECT `+tripSelectCols+`,
				COALESCE(exp.total_expense, 0) as total_expense,
				COALESCE(exp.pengeluaran_pribadi, 0) as pengeluaran_pribadi,
				COALESCE(exp.talangan_koperasi, 0) as talangan_koperasi,
				COALESCE(exp.talangan_count, 0) as talangan_count,
				COALESCE(tc.total_spb, 0) as total_spb,
				(t.user_id = $2) as is_owner,
				u.name as owner_name,
				0 as collabs_count
			FROM trips t
			JOIN users u ON t.user_id = u.id
			LEFT JOIN (
				SELECT e.trip_id,
					SUM(e.jumlah) as total_expense,
					SUM(CASE WHEN COALESCE(pm.billing_type, 'personal') != 'koperasi' THEN e.jumlah ELSE 0 END) as pengeluaran_pribadi,
					SUM(CASE WHEN COALESCE(pm.billing_type, 'personal') = 'koperasi' THEN e.jumlah ELSE 0 END) as talangan_koperasi,
					SUM(CASE WHEN COALESCE(pm.billing_type, 'personal') = 'talangan' THEN 1 ELSE 0 END) as talangan_count
				FROM expenses e
				LEFT JOIN payment_methods pm ON e.payment_method_id = pm.id
				GROUP BY e.trip_id
			) exp ON exp.trip_id = t.id
			LEFT JOIN (
				SELECT trip_id, SUM(total_amount) as total_spb
				FROM trip_components
				GROUP BY trip_id
			) tc ON tc.trip_id = t.id
			WHERE t.workspace_id = $1
			ORDER BY t.tanggal_mulai DESC
		`, wsID, userID)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		defer rows.Close()

		var trips []tripResponse
		for rows.Next() {
			var t model.Trip
			var totalExpense, pengeluaranPribadi, talanganKoperasi, totalSPB int64
			var talanganCount int
			var isOwner bool
			var ownerName string
			var collabsCount int

			if err := rows.Scan(
				&t.ID, &t.WorkspaceID, &t.Nama, &t.Tujuan, &t.LokasiAcara, &t.TanggalMulai, &t.TanggalSelesai,
				&t.Status, &t.JenisDinas, &t.NomorST, &t.NomorSPD, &t.NomorSPB, &t.KodeAkun,
				&t.UangDinas, &t.NominalMonita, &t.TanggalDibayar,
				&t.Catatan, &t.LinkMonita, &t.SettlementNote,
				&t.EstimasiTransport, &t.DokumenURL, &t.DokumenNama, &t.CreatedAt, &t.UpdatedAt,
				&totalExpense, &pengeluaranPribadi, &talanganKoperasi, &talanganCount, &totalSPB, &isOwner, &ownerName, &collabsCount,
			); err != nil {
				continue
			}
			resp := tripToResponse(t, totalExpense, pengeluaranPribadi, talanganKoperasi, totalSPB, isOwner, ownerName, collabsCount)
			resp.TalanganCount = talanganCount
			trips = append(trips, resp)
		}
		if trips == nil {
			trips = []tripResponse{}
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{"data": trips})
	}
}

func validateDokumenURL(db *sql.DB, wsID, tripID string, rawURL *string) error {
	if rawURL == nil || strings.TrimSpace(*rawURL) == "" {
		return nil
	}
	clean := filepath.ToSlash(filepath.Clean(*rawURL))
	if filepath.IsAbs(clean) || strings.HasPrefix(clean, "..") || !strings.HasPrefix(clean, "trips/") || !strings.HasSuffix(strings.ToLower(clean), ".pdf") {
		return errors.New("dokumen_url tidak valid")
	}
	*rawURL = clean

	var usedElsewhere bool
	err := db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM trips
			WHERE dokumen_url = $1 AND workspace_id != $2 AND ($3 = '' OR id::text != $3)
		)
	`, clean, wsID, tripID).Scan(&usedElsewhere)
	if err != nil {
		return err
	}
	if usedElsewhere {
		return errors.New("dokumen tidak valid untuk workspace ini")
	}
	return nil
}

func cleanupUnusedDokumen(ctx context.Context, db *sql.DB, st storage.Storage, oldURL string) {
	if st == nil || oldURL == "" {
		return
	}
	var refs int
	if err := db.QueryRow(`SELECT COUNT(*) FROM trips WHERE dokumen_url = $1`, oldURL).Scan(&refs); err == nil && refs == 0 {
		_ = st.Delete(ctx, oldURL)
	}
}

func CreateTrip(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID := auth.UserIDFromContext(r.Context())

		wsID, err := ResolveWorkspaceID(r, db, userID)
		if err != nil {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": err.Error()})
			return
		}

		var input struct {
			Nama              string                `json:"nama"`
			Tujuan            string                `json:"tujuan"`
			LokasiAcara       string                `json:"lokasi_acara"`
			TanggalMulai      string                `json:"tanggal_mulai"`
			TanggalSelesai    string                `json:"tanggal_selesai"`
			JenisDinas        string                `json:"jenis_dinas"`
			NomorST           string                `json:"nomor_st"`
			NomorSPD          string                `json:"nomor_spd"`
			NomorSPB          string                `json:"nomor_spb"`
			KodeAkun          string                `json:"kode_akun"`
			UangDinas         *int64                `json:"uang_dinas"`
			NominalMonita     *int64                `json:"nominal_monita"`
			EstimasiTransport *int64                `json:"estimasi_transport"`
			DokumenURL        *string               `json:"dokumen_url"`
			DokumenNama       *string               `json:"dokumen_nama"`
			TanggalDibayar    *string               `json:"tanggal_dibayar"`
			Catatan           string                `json:"catatan"`
			LinkMonita        string                `json:"link_monita"`
			Components        []model.TripComponent `json:"components"`
		}
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
			return
		}
		if input.Nama == "" || input.Tujuan == "" || input.TanggalMulai == "" || input.TanggalSelesai == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nama, tujuan, tanggal_mulai, tanggal_selesai required"})
			return
		}
		if input.JenisDinas == "" {
			input.JenisDinas = model.JenisDinasBiasa
		}
		if !model.ValidJenisDinas[input.JenisDinas] {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "jenis_dinas tidak valid"})
			return
		}

		mulai, err1 := time.Parse("2006-01-02", input.TanggalMulai)
		selesai, err2 := time.Parse("2006-01-02", input.TanggalSelesai)
		if err1 != nil || err2 != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid date format, use YYYY-MM-DD"})
			return
		}
		if selesai.Before(mulai) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "tanggal_selesai must be >= tanggal_mulai"})
			return
		}

		var dibayar *time.Time
		if input.TanggalDibayar != nil {
			t, err := time.Parse("2006-01-02", *input.TanggalDibayar)
			if err != nil {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid tanggal_dibayar format"})
				return
			}
			dibayar = &t
		}

		if err := validateDokumenURL(db, wsID, "", input.DokumenURL); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		if input.DokumenURL != nil && strings.TrimSpace(*input.DokumenURL) == "" {
			input.DokumenURL = nil
		}

		var normalizedComps []model.TripComponent
		var totalSPB int64
		if len(input.Components) > 0 {
			var compEst, compTaksi int64
			normalizedComps, compEst, compTaksi, totalSPB, err = validateAndNormalizeComponents(input.Components)
			if err != nil {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
				return
			}
			if input.NominalMonita == nil && compEst > 0 {
				input.NominalMonita = &compEst
			}
			if input.EstimasiTransport == nil && compTaksi > 0 {
				input.EstimasiTransport = &compTaksi
			}
		}

		initialStatus := model.StatusBerlangsung
		today := time.Now().In(time.FixedZone("WIB", 7*3600)).Format("2006-01-02")
		if selesai.Format("2006-01-02") < today {
			initialStatus = model.StatusSelesai
		}

		tx, err := db.Begin()
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		defer tx.Rollback()

		var trip model.Trip
		err = tx.QueryRow(`
			INSERT INTO trips (workspace_id, user_id, nama, tujuan, lokasi_acara, tanggal_mulai, tanggal_selesai, status, jenis_dinas, nomor_st, nomor_spd, nomor_spb, kode_akun, uang_dinas, nominal_monita, tanggal_dibayar, catatan, link_monita, estimasi_transport, dokumen_url, dokumen_nama)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
			RETURNING `+tripInsertCols+`
		`, wsID, userID, input.Nama, input.Tujuan, input.LokasiAcara, mulai, selesai, initialStatus,
			input.JenisDinas, input.NomorST, input.NomorSPD, input.NomorSPB, input.KodeAkun,
			input.UangDinas, input.NominalMonita, dibayar, input.Catatan, input.LinkMonita, input.EstimasiTransport, input.DokumenURL, input.DokumenNama).
			Scan(&trip.ID, &trip.WorkspaceID, &trip.Nama, &trip.Tujuan, &trip.LokasiAcara, &trip.TanggalMulai, &trip.TanggalSelesai,
				&trip.Status, &trip.JenisDinas, &trip.NomorST, &trip.NomorSPD, &trip.NomorSPB, &trip.KodeAkun,
				&trip.UangDinas, &trip.NominalMonita, &trip.TanggalDibayar,
				&trip.Catatan, &trip.LinkMonita, &trip.SettlementNote,
				&trip.EstimasiTransport, &trip.DokumenURL, &trip.DokumenNama, &trip.CreatedAt, &trip.UpdatedAt)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		if len(normalizedComps) > 0 {
			if err := saveTripComponentsTx(tx, trip.ID, normalizedComps); err != nil {
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				return
			}
		}

		if err := tx.Commit(); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		var ownerName string
		db.QueryRow("SELECT name FROM users WHERE id = $1", userID).Scan(&ownerName)
		writeJSON(w, http.StatusCreated, map[string]interface{}{"data": tripToResponse(trip, 0, 0, 0, totalSPB, true, ownerName, 0)})
	}
}

func GetTrip(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID := auth.UserIDFromContext(r.Context())
		role := auth.RoleFromContext(r.Context())
		id := r.PathValue("id")

		canAccess, isOwner, err := canAccessTrip(db, id, userID, role)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		if !canAccess {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
			return
		}

		var trip model.Trip
		var totalExpense, pengeluaranPribadi, talanganKoperasi, totalSPB int64
		var talanganCount int
		var tripOwnerID string
		var ownerName string

		err = db.QueryRow(`
			SELECT `+tripSelectCols+`,
				COALESCE(SUM(e.jumlah), 0),
				COALESCE(SUM(CASE WHEN COALESCE(pm.billing_type, 'personal') != 'koperasi' THEN e.jumlah ELSE 0 END), 0),
				COALESCE(SUM(CASE WHEN COALESCE(pm.billing_type, 'personal') = 'koperasi' THEN e.jumlah ELSE 0 END), 0),
				COALESCE(SUM(CASE WHEN COALESCE(pm.billing_type, 'personal') = 'talangan' THEN 1 ELSE 0 END), 0),
				COALESCE((SELECT SUM(tc.total_amount) FROM trip_components tc WHERE tc.trip_id = t.id), 0),
				t.user_id,
				u.name as owner_name
			FROM trips t
			JOIN users u ON t.user_id = u.id
			LEFT JOIN expenses e ON e.trip_id = t.id
			LEFT JOIN payment_methods pm ON e.payment_method_id = pm.id
			WHERE t.id = $1
			GROUP BY t.id, u.name
		`, id).Scan(
			&trip.ID, &trip.WorkspaceID, &trip.Nama, &trip.Tujuan, &trip.LokasiAcara, &trip.TanggalMulai, &trip.TanggalSelesai,
			&trip.Status, &trip.JenisDinas, &trip.NomorST, &trip.NomorSPD, &trip.NomorSPB, &trip.KodeAkun,
			&trip.UangDinas, &trip.NominalMonita, &trip.TanggalDibayar,
			&trip.Catatan, &trip.LinkMonita, &trip.SettlementNote,
			&trip.EstimasiTransport, &trip.DokumenURL, &trip.DokumenNama, &trip.CreatedAt, &trip.UpdatedAt,
			&totalExpense, &pengeluaranPribadi, &talanganKoperasi, &talanganCount, &totalSPB,
			&tripOwnerID, &ownerName)

		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		resp := tripToResponse(trip, totalExpense, pengeluaranPribadi, talanganKoperasi, totalSPB, isOwner, ownerName, 0)
		resp.TalanganCount = talanganCount
		writeJSON(w, http.StatusOK, map[string]interface{}{"data": resp})
	}
}

func UpdateTrip(db *sql.DB, st ...storage.Storage) http.HandlerFunc {
	var docStorage storage.Storage
	if len(st) > 0 {
		docStorage = st[0]
	}
	return func(w http.ResponseWriter, r *http.Request) {
		userID := auth.UserIDFromContext(r.Context())
		role := auth.RoleFromContext(r.Context())
		id := r.PathValue("id")

		canAccess, isOwner, err := canAccessTrip(db, id, userID, role)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		if !canAccess {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
			return
		}

		var input struct {
			Nama              *string        `json:"nama"`
			Tujuan            *string        `json:"tujuan"`
			LokasiAcara       *string        `json:"lokasi_acara"`
			TanggalMulai      *string        `json:"tanggal_mulai"`
			TanggalSelesai    *string        `json:"tanggal_selesai"`
			Status            *string        `json:"status"`
			JenisDinas        *string        `json:"jenis_dinas"`
			NomorST           *string        `json:"nomor_st"`
			NomorSPD          *string        `json:"nomor_spd"`
			NomorSPB          *string        `json:"nomor_spb"`
			KodeAkun          *string        `json:"kode_akun"`
			UangDinas         nullableInt64  `json:"uang_dinas"`
			NominalMonita     nullableInt64  `json:"nominal_monita"`
			EstimasiTransport nullableInt64  `json:"estimasi_transport"`
			TanggalDibayar    nullableString `json:"tanggal_dibayar"`
			Catatan           *string        `json:"catatan"`
			LinkMonita        *string        `json:"link_monita"`
			SettlementNote    *string        `json:"settlement_note"`
			DokumenURL        *string        `json:"dokumen_url"`
			DokumenNama       *string        `json:"dokumen_nama"`
		}
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
			return
		}

		var trip model.Trip
		var tripOwnerID string
		err = db.QueryRow(`SELECT `+tripSelectCols+`, t.user_id
			FROM trips t WHERE t.id = $1`, id).
			Scan(&trip.ID, &trip.WorkspaceID, &trip.Nama, &trip.Tujuan, &trip.LokasiAcara, &trip.TanggalMulai, &trip.TanggalSelesai,
				&trip.Status, &trip.JenisDinas, &trip.NomorST, &trip.NomorSPD, &trip.NomorSPB, &trip.KodeAkun,
				&trip.UangDinas, &trip.NominalMonita, &trip.TanggalDibayar,
				&trip.Catatan, &trip.LinkMonita, &trip.SettlementNote,
				&trip.EstimasiTransport, &trip.DokumenURL, &trip.DokumenNama, &trip.CreatedAt, &trip.UpdatedAt, &tripOwnerID)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		var oldDokumenURL string
		if trip.DokumenURL != nil {
			oldDokumenURL = *trip.DokumenURL
		}

		if err := validateDokumenURL(db, trip.WorkspaceID, trip.ID, input.DokumenURL); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}

		if input.Nama != nil {
			trip.Nama = *input.Nama
		}
		if input.Tujuan != nil {
			trip.Tujuan = *input.Tujuan
		}
		if input.LokasiAcara != nil {
			trip.LokasiAcara = *input.LokasiAcara
		}
		if input.TanggalMulai != nil {
			t, err := time.Parse("2006-01-02", *input.TanggalMulai)
			if err != nil {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid tanggal_mulai"})
				return
			}
			trip.TanggalMulai = t
		}
		if input.TanggalSelesai != nil {
			t, err := time.Parse("2006-01-02", *input.TanggalSelesai)
			if err != nil {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid tanggal_selesai"})
				return
			}
			trip.TanggalSelesai = t
		}
		if trip.TanggalSelesai.Before(trip.TanggalMulai) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "tanggal_selesai must be >= tanggal_mulai"})
			return
		}
		if input.Status != nil {
			if !model.ValidStatuses[*input.Status] {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid status, use: berlangsung, selesai, diajukan, lunas"})
				return
			}
			trip.Status = *input.Status
		}
		if input.JenisDinas != nil {
			if !model.ValidJenisDinas[*input.JenisDinas] {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid jenis_dinas"})
				return
			}
			trip.JenisDinas = *input.JenisDinas
		}
		if input.NomorST != nil {
			trip.NomorST = *input.NomorST
		}
		if input.NomorSPD != nil {
			trip.NomorSPD = *input.NomorSPD
		}
		if input.NomorSPB != nil {
			trip.NomorSPB = *input.NomorSPB
		}
		if input.KodeAkun != nil {
			trip.KodeAkun = *input.KodeAkun
		}
		if input.UangDinas.Set {
			trip.UangDinas = input.UangDinas.Value
		}
		if input.NominalMonita.Set {
			trip.NominalMonita = input.NominalMonita.Value
		}
		if input.EstimasiTransport.Set {
			trip.EstimasiTransport = input.EstimasiTransport.Value
		}
		if input.TanggalDibayar.Set {
			if input.TanggalDibayar.Value == nil || strings.TrimSpace(*input.TanggalDibayar.Value) == "" {
				trip.TanggalDibayar = nil
			} else {
				t, err := time.Parse("2006-01-02", *input.TanggalDibayar.Value)
				if err != nil {
					writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid tanggal_dibayar"})
					return
				}
				trip.TanggalDibayar = &t
			}
		}
		if input.Catatan != nil {
			trip.Catatan = *input.Catatan
		}
		if input.LinkMonita != nil {
			trip.LinkMonita = *input.LinkMonita
		}
		if input.SettlementNote != nil {
			trip.SettlementNote = *input.SettlementNote
		}
		if input.DokumenURL != nil {
			if strings.TrimSpace(*input.DokumenURL) == "" {
				trip.DokumenURL = nil
				trip.DokumenNama = nil
			} else {
				trip.DokumenURL = input.DokumenURL
			}
		}
		if input.DokumenNama != nil && trip.DokumenURL != nil {
			trip.DokumenNama = input.DokumenNama
		}

		err = db.QueryRow(`
			UPDATE trips SET nama=$1, tujuan=$2, lokasi_acara=$3, tanggal_mulai=$4, tanggal_selesai=$5,
				status=$6, jenis_dinas=$7, nomor_st=$8, nomor_spd=$9, nomor_spb=$10, kode_akun=$11,
				uang_dinas=$12, nominal_monita=$13, tanggal_dibayar=$14,
				catatan=$15, link_monita=$16, settlement_note=$17, estimasi_transport=$18,
				dokumen_url=$19, dokumen_nama=$20, updated_at=now()
			WHERE id=$21
			RETURNING updated_at
		`, trip.Nama, trip.Tujuan, trip.LokasiAcara, trip.TanggalMulai, trip.TanggalSelesai,
			trip.Status, trip.JenisDinas, trip.NomorST, trip.NomorSPD, trip.NomorSPB, trip.KodeAkun,
			trip.UangDinas, trip.NominalMonita, trip.TanggalDibayar,
			trip.Catatan, trip.LinkMonita, trip.SettlementNote, trip.EstimasiTransport,
			trip.DokumenURL, trip.DokumenNama, id).Scan(&trip.UpdatedAt)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		newDokumenURL := ""
		if trip.DokumenURL != nil {
			newDokumenURL = *trip.DokumenURL
		}
		if oldDokumenURL != "" && oldDokumenURL != newDokumenURL {
			cleanupUnusedDokumen(r.Context(), db, docStorage, oldDokumenURL)
		}

		// Re-fetch aggregate totals + owner name in one query
		var totalExpense, pengeluaranPribadi, talanganKoperasi, totalSPB int64
		var talanganCount int
		var ownerName string
		db.QueryRow(`
			SELECT
				COALESCE((SELECT SUM(e.jumlah) FROM expenses e WHERE e.trip_id = $1), 0),
				COALESCE((SELECT SUM(e.jumlah) FROM expenses e LEFT JOIN payment_methods pm ON e.payment_method_id = pm.id WHERE e.trip_id = $1 AND COALESCE(pm.billing_type, 'personal') != 'koperasi'), 0),
				COALESCE((SELECT SUM(e.jumlah) FROM expenses e LEFT JOIN payment_methods pm ON e.payment_method_id = pm.id WHERE e.trip_id = $1 AND COALESCE(pm.billing_type, 'personal') = 'koperasi'), 0),
				COALESCE((SELECT SUM(CASE WHEN COALESCE(pm.billing_type, 'personal') = 'talangan' THEN 1 ELSE 0 END) FROM expenses e LEFT JOIN payment_methods pm ON e.payment_method_id = pm.id WHERE e.trip_id = $1), 0),
				COALESCE((SELECT SUM(tc.total_amount) FROM trip_components tc WHERE tc.trip_id = $1), 0),
				COALESCE((SELECT name FROM users WHERE id = $2), '')
		`, id, tripOwnerID).Scan(&totalExpense, &pengeluaranPribadi, &talanganKoperasi, &talanganCount, &totalSPB, &ownerName)

		resp := tripToResponse(trip, totalExpense, pengeluaranPribadi, talanganKoperasi, totalSPB, isOwner, ownerName, 0)
		resp.TalanganCount = talanganCount
		writeJSON(w, http.StatusOK, map[string]interface{}{"data": resp})
	}
}

func DeleteTrip(db *sql.DB, st ...storage.Storage) http.HandlerFunc {
	var docStorage storage.Storage
	if len(st) > 0 {
		docStorage = st[0]
	}
	return func(w http.ResponseWriter, r *http.Request) {
		userID := auth.UserIDFromContext(r.Context())
		role := auth.RoleFromContext(r.Context())
		id := r.PathValue("id")

		canAccess, isOwner, err := canAccessTrip(db, id, userID, role)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		if !canAccess || (!isOwner && role != "admin") {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found or unauthorized"})
			return
		}

		var dokumenURL sql.NullString
		_ = db.QueryRow("SELECT dokumen_url FROM trips WHERE id = $1", id).Scan(&dokumenURL)

		result, err := db.Exec("DELETE FROM trips WHERE id = $1", id)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		rows, _ := result.RowsAffected()
		if rows == 0 {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
			return
		}
		if dokumenURL.Valid && dokumenURL.String != "" {
			cleanupUnusedDokumen(r.Context(), db, docStorage, dokumenURL.String)
		}
		w.WriteHeader(http.StatusNoContent)
	}
}
