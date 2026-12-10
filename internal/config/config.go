package config

import (
	"fmt"
	"os"
	"strings"
)

type Config struct {
	DatabaseURL        string
	GoogleClientID     string
	GoogleClientSecret string
	GoogleRedirectURL  string
	JWTSecret          string
	Port               string
	DevMode            bool
	CookieSecure       bool
}

func Load() Config {
	redirectURL := mustEnv("GOOGLE_REDIRECT_URL")
	devMode := os.Getenv("DEV_MODE") == "true" || os.Getenv("DEV_MODE") == "1"
	cookieSecure := os.Getenv("COOKIE_SECURE") == "true" ||
		strings.HasPrefix(strings.ToLower(redirectURL), "https://")
	cfg := Config{
		DatabaseURL:        mustEnv("DATABASE_URL"),
		GoogleClientID:     mustEnv("GOOGLE_CLIENT_ID"),
		GoogleClientSecret: mustEnv("GOOGLE_CLIENT_SECRET"),
		GoogleRedirectURL:  redirectURL,
		JWTSecret:          mustEnv("JWT_SECRET"),
		Port:               getEnv("PORT", "8080"),
		DevMode:            devMode,
		CookieSecure:       cookieSecure,
	}
	return cfg
}

func mustEnv(key string) string {
	v := os.Getenv(key)
	if v == "" {
		panic(fmt.Sprintf("required env var %s is not set", key))
	}
	return v
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
