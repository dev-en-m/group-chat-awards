// Package config reads all settings from environment variables.
package config

import (
	"errors"
	"fmt"
	"os"
)

type Config struct {
	DatabaseURL    string
	Port           string
	FrontendOrigin string
	LogLevel       string
}

// Load collects every missing value, so one run shows all problems at once.
func Load() (Config, error) {
	c := Config{
		DatabaseURL:    os.Getenv("DATABASE_URL"),
		Port:           getOr("PORT", "8080"),
		FrontendOrigin: os.Getenv("FRONTEND_ORIGIN"),
		LogLevel:       getOr("LOG_LEVEL", "info"),
	}
	var missing []error
	for name, value := range map[string]string{"DATABASE_URL": c.DatabaseURL, "FRONTEND_ORIGIN": c.FrontendOrigin} {
		if value == "" {
			missing = append(missing, fmt.Errorf("%s is not set", name))
		}
	}
	if len(missing) > 0 {
		return c, fmt.Errorf("configuration: %w", errors.Join(missing...))
	}
	return c, nil
}

func getOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
