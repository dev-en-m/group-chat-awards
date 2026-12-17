package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
	"github.com/dev-en-m/group-chat-awards/api/internal/config"
	"github.com/dev-en-m/group-chat-awards/api/internal/generate"
	"github.com/dev-en-m/group-chat-awards/api/internal/httpapi"
	"github.com/dev-en-m/group-chat-awards/api/internal/store"
	"github.com/dev-en-m/group-chat-awards/api/internal/stripe"
	"github.com/dev-en-m/group-chat-awards/api/internal/telemetry"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	var level slog.Level
	_ = level.UnmarshalText([]byte(cfg.LogLevel)) // an unknown value falls back to info
	log := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: level}))

	// Stop cleanly on Ctrl+C or when Docker sends SIGTERM.
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Error("database configuration", "error", err)
		os.Exit(1)
	}
	defer db.Close()

	deps := httpapi.Deps{
		Log:            log,
		DB:             db,
		Users:          store.NewUsers(db),
		Reports:        store.NewReports(db),
		Sessions:       auth.NewSessions(cfg.SessionSecret),
		Provider:       auth.NewWorkOS(cfg.WorkOSAPIKey, cfg.WorkOSClientID),
		FrontendOrigin: cfg.FrontendOrigin,
		PublicAPIURL:   cfg.PublicAPIURL,
		CookieDomain:   cfg.CookieDomain,

		StripeWebhookSecret: cfg.StripeWebhookSecret,
	}
	if cfg.StripeSecretKey != "" {
		deps.Checkout = stripe.New(cfg.StripeSecretKey)
		deps.Payments = store.NewPayments(db)
	}
	deps.Generations = store.NewGenerations(db)
	deps.Shares = store.NewShares(db)
	if cfg.OpenAIKey != "" {
		client := generate.NewOpenAI(cfg.OpenAIKey, cfg.OpenAIModel)
		deps.Generator = &generate.Generator{LLM: client, Mod: client, Timeout: 20 * time.Second}
		deps.ModelName = cfg.OpenAIModel
	}
	if cfg.LangfusePublicKey != "" && cfg.LangfuseSecretKey != "" {
		deps.Telemetry = telemetry.New(cfg.LangfusePublicKey, cfg.LangfuseSecretKey, cfg.LangfuseHost, cfg.LangfuseEnv)
	}
	handler := httpapi.NewRouter(deps)
	srv := &http.Server{Addr: ":" + cfg.Port, Handler: handler, ReadHeaderTimeout: 5 * time.Second}

	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		srv.Shutdown(shutdownCtx)
	}()

	log.Info("api starting", "port", cfg.Port)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Error("server stopped", "error", err)
		os.Exit(1)
	}
}
