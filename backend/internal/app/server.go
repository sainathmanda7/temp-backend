// Package app assembles the HTTP server: shared middleware, health checks,
// and (as they are built) each module's routes.
package app

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"myntup/internal/platform/httpx"
)

// Pinger is the slice of the database the health check needs.
type Pinger interface {
	Ping(ctx context.Context) error
}

type Deps struct {
	Log *slog.Logger
	DB  Pinger
}

// Handler returns the whole API as one http.Handler.
func Handler(d Deps) http.Handler {
	r := chi.NewRouter()
	// Outermost first: every request gets an ID, is logged, and a panic
	// anywhere below is caught and still logged with its status.
	r.Use(httpx.RequestID(d.Log), httpx.AccessLog, httpx.Recover, httpx.SecurityHeaders)
	r.NotFound(httpx.NotFound)
	r.MethodNotAllowed(httpx.MethodNotAllowed)

	// /healthz: the process is up (restart it if not).
	// /readyz:  it can serve traffic, including reaching the database (stop sending traffic if not).
	r.Get("/healthz", func(w http.ResponseWriter, r *http.Request) {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	r.Get("/readyz", httpx.Handle(func(w http.ResponseWriter, r *http.Request) error {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := d.DB.Ping(ctx); err != nil {
			httpx.Logger(r.Context()).Warn("not ready", "err", err)
			return httpx.NewError(http.StatusServiceUnavailable, httpx.CodeInternal, "Database unavailable.")
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return nil
	}))

	r.Route("/api/v1", func(r chi.Router) {
		// Console API. Modules mount their routes here in the next steps.
		r.NotFound(httpx.NotFound)
		r.MethodNotAllowed(httpx.MethodNotAllowed)
	})
	return r
}
