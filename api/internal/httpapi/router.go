package httpapi

import (
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Deps is everything the handlers need. main.go fills it in, and tests fill it with fakes.
type Deps struct {
	Log            *slog.Logger
	DB             *pgxpool.Pool
	Users          UserStore
	Sessions       *auth.Sessions
	Provider       auth.Provider
	FrontendOrigin string
	PublicAPIURL   string
	CookieDomain   string
	Reports        ReportStore
	Payments       PaymentStore
	Checkout       CheckoutCreator
	Generations    GenerateStore
	Generator      Generating
	Shares         ShareStore
	Telemetry      Telemetry
	ModelName      string

	StripeWebhookSecret string
}

func NewRouter(d Deps) http.Handler {
	h := &authHandlers{Deps: d, secure: strings.HasPrefix(d.PublicAPIURL, "https://")}
	rh := &reportHandlers{Deps: d}
	ph := &paymentHandlers{Deps: d}
	gh := &generateHandlers{Deps: d}
	sh := &shareHandlers{Deps: d}
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP) // nginx sends the real client address
	r.Use(requestLogger(d.Log))
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(60 * time.Second)) // room for the 20-second AI call plus 1 retry
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{d.FrontendOrigin}, // only our frontend, never "*"
		AllowedMethods:   []string{"GET", "POST", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Content-Type"},
		AllowCredentials: true, // the browser may send the session cookie
		MaxAge:           300,
	}))
	r.Get("/healthz", health(d.DB))
	r.Get("/auth/login", h.login)
	r.Get("/auth/callback", h.callback)
	r.Post("/auth/logout", h.logout)
	r.Post("/webhooks/stripe", ph.webhook)
	r.Get("/s/{code}", sh.public)
	r.Route("/v1", func(r chi.Router) {
		r.Use(h.requireUser) // everything under /v1 needs a signed-in user
		r.Get("/me", h.me)
		r.Get("/reports", rh.list)
		r.Post("/reports", rh.create)
		r.Get("/reports/{id}", rh.get)
		r.Post("/reports/{id}/checkout", ph.checkout)
		r.Post("/reports/{id}/generate", gh.generate)
		r.Post("/reports/{id}/feedback", gh.feedback)
		r.Post("/reports/{id}/share", sh.create)
		r.Delete("/reports/{id}/share", sh.revoke)
	})
	return r
}
