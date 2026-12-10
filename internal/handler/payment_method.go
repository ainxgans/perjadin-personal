package handler

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/maulana/perjadin-personal/internal/model"
)

func inferBillingType(nama string) string {
	lower := strings.ToLower(nama)
	if strings.Contains(lower, "koperasi") {
		return model.BillingKoperasi
	}
	if strings.Contains(lower, "talangan") {
		return model.BillingTalangan
	}
	return model.BillingPersonal
}

func ListPaymentMethods(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query("SELECT id, nama, COALESCE(billing_type, 'personal'), created_at FROM payment_methods ORDER BY nama")
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		defer rows.Close()

		var pms []map[string]interface{}
		for rows.Next() {
			var id, nama, billingType string
			var createdAt sql.NullTime
			if err := rows.Scan(&id, &nama, &billingType, &createdAt); err != nil {
				continue
			}
			pms = append(pms, map[string]interface{}{
				"id":           id,
				"nama":         nama,
				"billing_type": billingType,
				"created_at":   createdAt.Time,
			})
		}
		if pms == nil {
			pms = []map[string]interface{}{}
		}
		w.Header().Set("Cache-Control", "private, max-age=60")
		writeJSON(w, http.StatusOK, map[string]interface{}{"data": pms})
	}
}

func CreatePaymentMethod(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Nama        string `json:"nama"`
			BillingType string `json:"billing_type"`
		}
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil || strings.TrimSpace(input.Nama) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nama is required"})
			return
		}
		nama := strings.TrimSpace(input.Nama)
		bt := strings.TrimSpace(input.BillingType)
		if bt == "" {
			bt = inferBillingType(nama)
		}
		if !model.ValidBillingTypes[bt] {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid billing_type, use: personal, talangan, koperasi"})
			return
		}

		var id string
		var createdAt sql.NullTime
		err := db.QueryRow("INSERT INTO payment_methods (nama, billing_type) VALUES ($1, $2) RETURNING id, created_at", nama, bt).
			Scan(&id, &createdAt)
		if err != nil {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "payment method already exists"})
			return
		}
		writeJSON(w, http.StatusCreated, map[string]interface{}{
			"data": map[string]interface{}{"id": id, "nama": nama, "billing_type": bt, "created_at": createdAt.Time},
		})
	}
}

func UpdatePaymentMethod(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		var input struct {
			Nama        string  `json:"nama"`
			BillingType *string `json:"billing_type"`
		}
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil || strings.TrimSpace(input.Nama) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nama is required"})
			return
		}
		nama := strings.TrimSpace(input.Nama)
		if input.BillingType != nil {
			bt := strings.TrimSpace(*input.BillingType)
			if !model.ValidBillingTypes[bt] {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid billing_type, use: personal, talangan, koperasi"})
				return
			}
			input.BillingType = &bt
		}

		var updatedBT string
		err := db.QueryRow(`
			UPDATE payment_methods
			SET nama = $1, billing_type = COALESCE($2, billing_type)
			WHERE id = $3
			RETURNING COALESCE(billing_type, 'personal')
		`, nama, input.BillingType, id).Scan(&updatedBT)
		if err == sql.ErrNoRows {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
			return
		}
		if err != nil {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "name conflict"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"data": map[string]interface{}{"id": id, "nama": nama, "billing_type": updatedBT},
		})
	}
}

func DeletePaymentMethod(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")

		var count int
		db.QueryRow("SELECT COUNT(*) FROM expenses WHERE payment_method_id = $1", id).Scan(&count)
		if count > 0 {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "payment method is in use"})
			return
		}

		result, err := db.Exec("DELETE FROM payment_methods WHERE id = $1", id)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		rows, _ := result.RowsAffected()
		if rows == 0 {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}
