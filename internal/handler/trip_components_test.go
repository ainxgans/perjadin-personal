package handler

import (
	"net/http"
	"testing"

	"github.com/maulana/perjadin-personal/internal/auth"
)

func setupTripComponentRoutes() http.Handler {
	mux := http.NewServeMux()
	authMW := auth.AuthMiddleware(testJWTSecret)

	mux.Handle("GET /api/trips/estimate", authMW(http.HandlerFunc(EstimateTripBudget(testDB))))
	mux.Handle("POST /api/trips/parse-monita", authMW(http.HandlerFunc(ParseMonitaHandler(testDB))))
	mux.Handle("GET /api/trips/{id}/components", authMW(http.HandlerFunc(GetTripComponents(testDB))))
	mux.Handle("PUT /api/trips/{id}/components", authMW(http.HandlerFunc(PutTripComponents(testDB))))
	mux.Handle("POST /api/trips", authMW(http.HandlerFunc(CreateTrip(testDB))))
	mux.Handle("GET /api/trips/{id}", authMW(http.HandlerFunc(GetTrip(testDB))))
	return mux
}

func TestEstimateTripBudget_FullboardAndBiasa(t *testing.T) {
	cleanupTestData(t)
	userID := createTestUser(t, "est-user", "est@test.com", "user")
	cookie := authCookie(t, userID, "user")
	h := setupTripComponentRoutes()

	// Ensure Jawa Barat SBM rate exists
	_, _ = testDB.Exec(`
		INSERT INTO sbm_rates (provinsi, ibukota, kota, uang_harian, uang_harian_fullboard, uang_harian_dalam_kota, uang_transport)
		VALUES ('Jawa Barat', 'Bandung', ARRAY['Bandung','Bekasi'], 430000, 130000, 170000, 0)
		ON CONFLICT (LOWER(provinsi)) DO UPDATE
		SET kota = ARRAY['Bandung','Bekasi'], uang_harian = 430000, uang_harian_fullboard = 130000
	`)

	// Fullboard 3 days in Bekasi -> 1*430000 + 2*130000 = 690000
	rec := doRequest(t, h, "GET", "/api/trips/estimate?tujuan=Bekasi,+Jawa+Barat&days=3&jenis_dinas=fullboard", "", cookie)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	data := parseJSON(t, rec)["data"].(map[string]interface{})
	if int64(data["estimasi_masuk_rekening"].(float64)) != 690000 {
		t.Errorf("expected fullboard 3 days estimasi=690000, got %v", data["estimasi_masuk_rekening"])
	}

	// Biasa 3 days in Bandung -> 3*430000 = 1290000
	rec2 := doRequest(t, h, "GET", "/api/trips/estimate?tujuan=Bandung,+Jawa+Barat&days=3&jenis_dinas=biasa", "", cookie)
	if rec2.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec2.Code, rec2.Body.String())
	}
	data2 := parseJSON(t, rec2)["data"].(map[string]interface{})
	if int64(data2["estimasi_masuk_rekening"].(float64)) != 1290000 {
		t.Errorf("expected biasa 3 days estimasi=1290000, got %v", data2["estimasi_masuk_rekening"])
	}
}

func TestPutTripComponents_UpdatesNominalMonitaAndTotalSPB(t *testing.T) {
	cleanupTestData(t)
	userID := createTestUser(t, "comp-user", "comp@test.com", "user")
	cookie := authCookie(t, userID, "user")
	h := setupTripComponentRoutes()

	tripID := createTestTripWithWorkspace(t, userID, "Jogja Silvia", "Yogyakarta, DI Yogyakarta", "2026-11-17", "2026-11-20")

	payload := `{
		"jenis_dinas": "biasa",
		"nomor_st": "3585/ST/SBPH/2026",
		"components": [
			{"component_type": "uang_harian", "label": "Uang Harian & Rapat", "qty": 1, "unit_amount": 810000, "total_amount": 810000, "payout_target": "rekening_saya", "source": "monita"},
			{"component_type": "taksi_riil", "label": "Taksi", "qty": 1, "unit_amount": 1016000, "total_amount": 1016000, "payout_target": "rekening_saya", "source": "monita"},
			{"component_type": "hotel", "label": "New Saphir", "qty": 3, "unit_amount": 845000, "total_amount": 2535000, "payout_target": "koperasi", "source": "monita"}
		]
	}`
	rec := doRequest(t, h, "PUT", "/api/trips/"+tripID+"/components", payload, cookie)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	data := parseJSON(t, rec)["data"].(map[string]interface{})
	if int64(data["estimasi_masuk_rekening"].(float64)) != 1826000 {
		t.Errorf("expected estimasi_masuk_rekening=1826000, got %v", data["estimasi_masuk_rekening"])
	}
	if int64(data["total_spb"].(float64)) != 4361000 {
		t.Errorf("expected total_spb=4361000, got %v", data["total_spb"])
	}

	// Verify GET /api/trips/{id} reflects nominal_monita=1826000 and total_spb=4361000
	recTrip := doRequest(t, h, "GET", "/api/trips/"+tripID, "", cookie)
	if recTrip.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", recTrip.Code)
	}
	tripData := parseJSON(t, recTrip)["data"].(map[string]interface{})
	if int64(tripData["nominal_monita"].(float64)) != 1826000 {
		t.Errorf("expected trip.nominal_monita=1826000, got %v", tripData["nominal_monita"])
	}
	if int64(tripData["total_spb"].(float64)) != 4361000 {
		t.Errorf("expected trip.total_spb=4361000, got %v", tripData["total_spb"])
	}
	if tripData["nomor_st"] != "3585/ST/SBPH/2026" {
		t.Errorf("expected nomor_st 3585/ST/SBPH/2026, got %v", tripData["nomor_st"])
	}
}
