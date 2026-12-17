package httpapi

import (
	"log/slog"
	"net/http"
	"strings"

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
	"github.com/go-chi/chi/v5"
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
}

func NewRouter(d Deps) http.Handler {
	h := &authHandlers{Deps: d, secure: strings.HasPrefix(d.PublicAPIURL, "https://")}
	r := chi.NewRouter()
	// ... keep the same r.Use(...) lines, but use d.Log and d.FrontendOrigin ...
	r.Get("/healthz", health(d.DB))
	r.Get("/auth/login", h.login)
	r.Get("/auth/callback", h.callback)
	r.Post("/auth/logout", h.logout)
	r.Route("/v1", func(r chi.Router) {
		r.Use(h.requireUser) // everything under /v1 needs a signed-in user
		r.Get("/me", h.me)
	})
	return r
}
