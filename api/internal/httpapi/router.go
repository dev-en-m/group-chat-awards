package httpapi

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/jackc/pgx/v5/pgxpool"
)

// NewRouter sets up middleware, then routes. The order matters: the request id comes first,
// so every log line has it, and recovery comes after the logger, so a panic is logged as a 500.
func NewRouter(log *slog.Logger, db *pgxpool.Pool, frontendOrigin string) http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP) // nginx sends the real client address
	r.Use(requestLogger(log))
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(60 * time.Second)) // room for the 20-second AI call plus 1 retry
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{frontendOrigin}, // only our frontend, never "*"
		AllowedMethods:   []string{"GET", "POST", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Content-Type"},
		AllowCredentials: true, // the browser may send the session cookie
		MaxAge:           300,
	}))
	r.Get("/healthz", health(db))
	return r
}
