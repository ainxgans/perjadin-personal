package handler

import (
	"net/http"
	"testing"

	"github.com/maulana/perjadin-personal/internal/auth"
)

func setupDashboardRoutes() http.Handler {
	mux := http.NewServeMux()
	authMW := auth.AuthMiddleware(testJWTSecret)
	mux.Handle("GET /api/dashboard", authMW(http.HandlerFunc(GetDashboard(testDB))))
	return mux
}

func TestDashboard_BelumLunas(t *testing.T) {
	cleanupTestData(t)
	userID := createTestUser(t, "google-user", "user@test.com", "user")
	cookie := authCookie(t, userID, "user")
	handler := setupDashboardRoutes()

	// Create trip without payment
	var tripID string
	testDB.QueryRow(`INSERT INTO trips (user_id, nama, tujuan, tanggal_mulai, tanggal_selesai)
		VALUES ($1, 'Trip', 'A', '2026-01-01', '2026-01-05') RETURNING id`, userID).Scan(&tripID)

	// Add expense with Pribadi (should NOT count as talangan)
	var pmPribadiID string
	testDB.QueryRow("SELECT id FROM payment_methods WHERE nama = 'Pribadi'").Scan(&pmPribadiID)
	var catID string
	testDB.QueryRow("SELECT id FROM categories WHERE nama = 'Makan'").Scan(&catID)
	testDB.Exec(`INSERT INTO expenses (trip_id, category_id, payment_method_id, deskripsi, jumlah, tanggal)
		VALUES ($1, $2, $3, 'makan', 50000, '2026-01-02')`, tripID, catID, pmPribadiID)

	// Add expense with Talangan (SHOULD count as talangan belum lunas)
	var pmTalanganID string
	testDB.QueryRow("SELECT id FROM payment_methods WHERE nama = 'Talangan'").Scan(&pmTalanganID)
	testDB.Exec(`INSERT INTO expenses (trip_id, category_id, payment_method_id, deskripsi, jumlah, tanggal)
		VALUES ($1, $2, $3, 'hotel talangan', 75000, '2026-01-02')`, tripID, catID, pmTalanganID)

	rec := doRequest(t, handler, "GET", "/api/dashboard", "", cookie)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	body := parseJSON(t, rec)
	data := body["data"].(map[string]interface{})
	belumLunas := int64(data["belum_lunas"].(float64))
	if belumLunas != 75000 {
		t.Errorf("expected belum_lunas=75000, got %d", belumLunas)
	}
}

func TestDashboard_PemasukanBulanLalu(t *testing.T) {
	cleanupTestData(t)
	userID := createTestUser(t, "google-user", "user@test.com", "user")
	cookie := authCookie(t, userID, "user")
	handler := setupDashboardRoutes()

	// Create selesai trip paid last month
	testDB.Exec(`INSERT INTO trips (user_id, nama, tujuan, tanggal_mulai, tanggal_selesai, status, uang_dinas, tanggal_dibayar)
		VALUES ($1, 'Done', 'A', '2026-10-01', '2026-10-05', 'lunas', 3000000,
			date_trunc('month', now() - interval '1 month') + interval '15 days')`, userID)

	rec := doRequest(t, handler, "GET", "/api/dashboard", "", cookie)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	body := parseJSON(t, rec)
	data := body["data"].(map[string]interface{})
	pemasukan := int64(data["pemasukan_bulan_lalu"].(float64))
	if pemasukan != 3000000 {
		t.Errorf("expected pemasukan_bulan_lalu=3000000, got %d", pemasukan)
	}
}

func TestDashboard_EstimasiBelumCair(t *testing.T) {
	cleanupTestData(t)
	userID := createTestUser(t, "google-user-est", "userest@test.com", "user")
	cookie := authCookie(t, userID, "user")
	handler := setupDashboardRoutes()

	// Unpaid trip with nominal_monita -> included
	testDB.Exec(`INSERT INTO trips (user_id, nama, tujuan, tanggal_mulai, tanggal_selesai, status, nominal_monita)
		VALUES ($1, 'Unpaid', 'Bogor', '2026-11-01', '2026-11-02', 'diajukan', 1500000)`, userID)
	// Trip where uang_dinas already entered even if status not yet lunas -> excluded
	testDB.Exec(`INSERT INTO trips (user_id, nama, tujuan, tanggal_mulai, tanggal_selesai, status, nominal_monita, uang_dinas)
		VALUES ($1, 'AlreadyPaid', 'Bandung', '2026-11-05', '2026-11-06', 'diajukan', 2000000, 1800000)`, userID)

	rec := doRequest(t, handler, "GET", "/api/dashboard", "", cookie)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	data := parseJSON(t, rec)["data"].(map[string]interface{})
	est := int64(data["estimasi_belum_cair"].(float64))
	if est != 1500000 {
		t.Errorf("expected estimasi_belum_cair=1500000, got %d", est)
	}
}
