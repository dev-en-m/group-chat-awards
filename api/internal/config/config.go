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
	PublicAPIURL   string
	CookieDomain   string
	SessionSecret  string
	WorkOSAPIKey   string
	WorkOSClientID string

	StripeSecretKey     string
	StripeWebhookSecret string

	OpenAIKey   string
	OpenAIModel string

	LangfusePublicKey string
	LangfuseSecretKey string
	LangfuseHost      string
	LangfuseEnv       string
}

// Load collects every missing value, so one run shows all problems at once.
func Load() (Config, error) {
	c := Config{
		DatabaseURL:    os.Getenv("DATABASE_URL"),
		Port:           getOr("PORT", "8080"),
		FrontendOrigin: os.Getenv("FRONTEND_ORIGIN"),
		LogLevel:       getOr("LOG_LEVEL", "info"),
		PublicAPIURL:   os.Getenv("PUBLIC_API_URL"),
		CookieDomain:   os.Getenv("COOKIE_DOMAIN"), // may be empty
		SessionSecret:  os.Getenv("SESSION_SECRET"),
		WorkOSAPIKey:   os.Getenv("WORKOS_API_KEY"),
		WorkOSClientID: os.Getenv("WORKOS_CLIENT_ID"),

		StripeSecretKey:     os.Getenv("STRIPE_SECRET_KEY"),
		StripeWebhookSecret: os.Getenv("STRIPE_WEBHOOK_SECRET"),

		OpenAIKey:   os.Getenv("OPENAI_API_KEY"),
		OpenAIModel: getOr("OPENAI_MODEL", "gpt-4o-mini"),

		LangfusePublicKey: os.Getenv("LANGFUSE_PUBLIC_KEY"),
		LangfuseSecretKey: os.Getenv("LANGFUSE_SECRET_KEY"),
		LangfuseHost:      os.Getenv("LANGFUSE_HOST"),
		LangfuseEnv:       os.Getenv("LANGFUSE_ENVIRONMENT"),
	}
	var problems []error
	for _, v := range []struct{ name, value string }{
		{"DATABASE_URL", c.DatabaseURL}, {"FRONTEND_ORIGIN", c.FrontendOrigin},
		{"PUBLIC_API_URL", c.PublicAPIURL}, {"SESSION_SECRET", c.SessionSecret},
		{"WORKOS_API_KEY", c.WorkOSAPIKey}, {"WORKOS_CLIENT_ID", c.WorkOSClientID},
	} {
		if v.value == "" {
			problems = append(problems, fmt.Errorf("%s is not set", v.name))
		}
	}
	if c.SessionSecret != "" && len(c.SessionSecret) < 32 {
		problems = append(problems, errors.New("SESSION_SECRET must be at least 32 characters"))
	}
	if len(problems) > 0 {
		return c, fmt.Errorf("configuration: %w", errors.Join(problems...))
	}
	return c, nil
}

func getOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
