package main

import (
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/maulana/perjadin-personal/internal/auth"
	"github.com/maulana/perjadin-personal/internal/config"
	"github.com/maulana/perjadin-personal/internal/db"
	"github.com/maulana/perjadin-personal/internal/handler"
	"github.com/maulana/perjadin-personal/internal/storage"
)

func main() {
	cfg := config.Load()

	database, err := db.Connect(cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}
	defer database.Close()

	if err := db.Migrate(database, "internal/db/migrations"); err != nil {
		log.Fatalf("db migrate: %v", err)
	}

	mux := http.NewServeMux()
	authMW := auth.AuthMiddleware(cfg.JWTSecret)
	adminMW := auth.AdminMiddleware()

	// Health check
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	})

	// Auth routes
	mux.HandleFunc("GET /auth/google", auth.GoogleLoginHandler(cfg))
	mux.HandleFunc("GET /auth/google/callback", auth.GoogleCallbackHandler(cfg, database))
	if cfg.DevMode {
		mux.HandleFunc("GET /auth/dev-login", auth.DevLoginHandler(cfg, database))
	}
	mux.Handle("GET /auth/me", authMW(http.HandlerFunc(auth.MeHandler(database))))
	mux.HandleFunc("POST /auth/logout", auth.LogoutHandler(cfg.CookieSecure))

	// Admin — Categories
	mux.Handle("POST /api/admin/categories", authMW(adminMW(http.HandlerFunc(handler.CreateCategory(database)))))
	mux.Handle("PUT /api/admin/categories/{id}", authMW(adminMW(http.HandlerFunc(handler.UpdateCategory(database)))))
	mux.Handle("DELETE /api/admin/categories/{id}", authMW(adminMW(http.HandlerFunc(handler.DeleteCategory(database)))))

	// Admin — Payment Methods
	mux.Handle("POST /api/admin/payment-methods", authMW(adminMW(http.HandlerFunc(handler.CreatePaymentMethod(database)))))
	mux.Handle("PUT /api/admin/payment-methods/{id}", authMW(adminMW(http.HandlerFunc(handler.UpdatePaymentMethod(database)))))
	mux.Handle("DELETE /api/admin/payment-methods/{id}", authMW(adminMW(http.HandlerFunc(handler.DeletePaymentMethod(database)))))

	// Admin — User Management & Stats
	mux.Handle("GET /api/admin/users", authMW(adminMW(http.HandlerFunc(handler.ListAdminUsers(database)))))
	mux.Handle("POST /api/admin/users", authMW(adminMW(http.HandlerFunc(handler.CreateAdminUser(database)))))
	mux.Handle("PUT /api/admin/users/{id}/role", authMW(adminMW(http.HandlerFunc(handler.UpdateUserRole(database)))))
	mux.Handle("GET /api/admin/stats", authMW(adminMW(http.HandlerFunc(handler.GetAdminStats(database)))))

	// User read — Master Data
	mux.Handle("GET /api/categories", authMW(http.HandlerFunc(handler.ListCategories(database))))
	mux.Handle("GET /api/payment-methods", authMW(http.HandlerFunc(handler.ListPaymentMethods(database))))
	mux.Handle("GET /api/sbm", authMW(http.HandlerFunc(handler.ListSBM(database))))

	// Admin — SBM Rates
	mux.Handle("POST /api/admin/sbm", authMW(adminMW(http.HandlerFunc(handler.CreateSBM(database)))))
	mux.Handle("PUT /api/admin/sbm/{id}", authMW(adminMW(http.HandlerFunc(handler.UpdateSBM(database)))))
	mux.Handle("DELETE /api/admin/sbm/{id}", authMW(adminMW(http.HandlerFunc(handler.DeleteSBM(database)))))

	// User search
	mux.Handle("GET /api/users", authMW(http.HandlerFunc(handler.SearchUsers(database))))

	// Workspaces
	mux.Handle("GET /api/workspaces", authMW(http.HandlerFunc(handler.ListWorkspaces(database))))
	mux.Handle("POST /api/workspaces", authMW(http.HandlerFunc(handler.CreateWorkspace(database))))
	mux.Handle("GET /api/workspaces/current", authMW(http.HandlerFunc(handler.GetCurrentWorkspace(database))))
	mux.Handle("POST /api/workspaces/join", authMW(http.HandlerFunc(handler.JoinWorkspace(database))))
	mux.Handle("POST /api/workspaces/regenerate-code", authMW(http.HandlerFunc(handler.RegenerateJoinCode(database))))
	mux.Handle("DELETE /api/workspaces/{id}/members/{userID}", authMW(http.HandlerFunc(handler.RemoveWorkspaceMember(database))))

	// Trips
	uploadDir := os.Getenv("UPLOAD_DIR")
	if uploadDir == "" {
		uploadDir = "uploads"
	}
	docStorage := storage.NewLocalStorage(uploadDir)

	mux.Handle("GET /api/trips", authMW(http.HandlerFunc(handler.ListTrips(database))))
	mux.Handle("POST /api/trips", authMW(http.HandlerFunc(handler.CreateTrip(database))))
	mux.Handle("GET /api/trips/estimate", authMW(http.HandlerFunc(handler.EstimateTripBudget(database))))
	mux.Handle("POST /api/trips/parse-monita", authMW(http.HandlerFunc(handler.ParseMonitaHandler(database))))
	mux.Handle("POST /api/trips/parse-document", authMW(http.HandlerFunc(handler.ParseDocumentHandler(database, docStorage))))
	mux.Handle("GET /api/trips/{id}", authMW(http.HandlerFunc(handler.GetTrip(database))))
	mux.Handle("GET /api/trips/{id}/components", authMW(http.HandlerFunc(handler.GetTripComponents(database))))
	mux.Handle("PUT /api/trips/{id}/components", authMW(http.HandlerFunc(handler.PutTripComponents(database))))
	mux.Handle("GET /api/trips/{id}/dokumen", authMW(http.HandlerFunc(handler.ServeTripDokumenHandler(database, docStorage))))
	mux.Handle("PUT /api/trips/{id}", authMW(http.HandlerFunc(handler.UpdateTrip(database, docStorage))))
	mux.Handle("DELETE /api/trips/{id}", authMW(http.HandlerFunc(handler.DeleteTrip(database, docStorage))))

	// Dashboard & Analytics
	mux.Handle("GET /api/dashboard", authMW(http.HandlerFunc(handler.GetDashboard(database))))
	mux.Handle("GET /api/analytics", authMW(http.HandlerFunc(handler.GetAnalytics(database))))

	// Expenses
	mux.Handle("GET /api/trips/{tripID}/expenses", authMW(http.HandlerFunc(handler.ListExpenses(database))))
	mux.Handle("POST /api/trips/{tripID}/expenses", authMW(http.HandlerFunc(handler.CreateExpense(database))))
	mux.Handle("PUT /api/expenses/{id}", authMW(http.HandlerFunc(handler.UpdateExpense(database))))
	mux.Handle("DELETE /api/expenses/{id}", authMW(http.HandlerFunc(handler.DeleteExpense(database))))

	// Serve static frontend (with SPA fallback)
	distDir := "web/dist"
	if _, err := os.Stat(distDir); err == nil {
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			// Don't intercept API/auth routes
			if strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/auth/") {
				http.NotFound(w, r)
				return
			}
			path := filepath.Join(distDir, r.URL.Path)
			if fi, err := os.Stat(path); err == nil && !fi.IsDir() {
				if strings.HasPrefix(r.URL.Path, "/assets/") {
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				} else if r.URL.Path == "/sw.js" || r.URL.Path == "/index.html" {
					w.Header().Set("Cache-Control", "no-cache")
				}
				http.ServeFile(w, r, path)
				return
			}
			// SPA fallback
			w.Header().Set("Cache-Control", "no-cache")
			http.ServeFile(w, r, filepath.Join(distDir, "index.html"))
		})
	}

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           gzipMiddleware(mux),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		log.Printf("server starting on :%s", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server: %v", err)
		}
	}()

	<-ctx.Done()
	log.Println("shutting down server...")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("server shutdown error: %v", err)
	}
}

var gzipPool = sync.Pool{
	New: func() any {
		gz, _ := gzip.NewWriterLevel(io.Discard, gzip.BestSpeed)
		return gz
	},
}

type gzipResponseWriter struct {
	http.ResponseWriter
	gz       *gzip.Writer
	skipGzip bool
	decided  bool
}

func (g *gzipResponseWriter) initGzipIfNeeded(statusCode int) {
	if g.decided {
		return
	}
	g.decided = true
	if statusCode == http.StatusNoContent || statusCode == http.StatusNotModified || statusCode < 200 {
		g.skipGzip = true
		return
	}
	g.Header().Del("Content-Length")
	g.Header().Set("Content-Encoding", "gzip")
	g.Header().Add("Vary", "Accept-Encoding")
	gz := gzipPool.Get().(*gzip.Writer)
	gz.Reset(g.ResponseWriter)
	g.gz = gz
}

func (g *gzipResponseWriter) WriteHeader(statusCode int) {
	g.initGzipIfNeeded(statusCode)
	g.ResponseWriter.WriteHeader(statusCode)
}

func (g *gzipResponseWriter) Write(b []byte) (int, error) {
	g.initGzipIfNeeded(http.StatusOK)
	if g.skipGzip || g.gz == nil {
		return g.ResponseWriter.Write(b)
	}
	return g.gz.Write(b)
}

func (g *gzipResponseWriter) Unwrap() http.ResponseWriter {
	return g.ResponseWriter
}

func (g *gzipResponseWriter) Close() {
	if g.gz != nil {
		_ = g.gz.Close()
		gzipPool.Put(g.gz)
		g.gz = nil
	}
}

func isPrecompressedPath(p string) bool {
	ext := strings.ToLower(filepath.Ext(p))
	switch ext {
	case ".png", ".jpg", ".jpeg", ".webp", ".woff2", ".pdf", ".gz", ".br":
		return true
	default:
		return false
	}
}

func gzipMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") ||
			strings.HasSuffix(r.URL.Path, "/dokumen") ||
			strings.HasPrefix(r.URL.Path, "/icons/") ||
			isPrecompressedPath(r.URL.Path) ||
			r.URL.Path == "/healthz" {
			next.ServeHTTP(w, r)
			return
		}
		gw := &gzipResponseWriter{ResponseWriter: w}
		defer gw.Close()
		next.ServeHTTP(gw, r)
	})
}
