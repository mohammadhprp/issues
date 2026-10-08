// Package server assembles the HTTP router and middleware. Domain handlers are
// injected via Deps so that cmd/api owns all construction.
package server

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/go-chi/httprate"

	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/workspace"
)

// Deps holds every handler and service the router needs.
type Deps struct {
	DB  *db.DB
	Cfg *config.Config

	Auth      *auth.Handler
	Workspace *workspace.Handler

	// Additional domain handlers are attached here as they are implemented.
	ExtraRoutes  []func(r chi.Router)
	PublicRoutes []func(r chi.Router)
}

// NewRouter builds the full application router.
func NewRouter(d Deps) http.Handler {
	r := chi.NewRouter()

	r.Use(httpx.RequestIDMiddleware)
	r.Use(httpx.Logger)
	r.Use(httpx.Recoverer)
	r.Use(middleware.RealIP)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   allowedOrigins(d.Cfg),
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-Request-ID"},
		ExposedHeaders:   []string{"X-Request-ID"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Get("/healthz", d.health)
	r.Get("/readyz", d.ready)

	r.Route("/api/v1", func(r chi.Router) {
		// Public routes (no session required).
		r.Group(func(r chi.Router) {
			// Credential endpoints are rate limited by IP.
			r.Group(func(r chi.Router) {
				r.Use(httprate.LimitByIP(30, time.Minute))
				r.Post("/auth/register", d.Auth.Register)
				r.Post("/auth/login", d.Auth.Login)
				r.Post("/auth/forgot-password", d.Auth.ForgotPassword)
				r.Post("/auth/reset-password", d.Auth.ResetPassword)
			})
			r.Post("/auth/logout", d.Auth.Logout)
			for _, fn := range d.PublicRoutes {
				fn(r)
			}
		})

		// Authenticated routes. All domain handlers register flat absolute paths,
		// so they compose on one router without overlapping mounts.
		r.Group(func(r chi.Router) {
			r.Use(auth.RequireAuth(d.Auth.Service(), d.Cfg))
			r.Get("/auth/me", d.Auth.Me)
			d.Workspace.Routes(r)
			for _, fn := range d.ExtraRoutes {
				fn(r)
			}
		})
	})

	r.NotFound(notFound)
	r.MethodNotAllowed(notFound)
	return r
}

func (d Deps) health(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, http.StatusOK, map[string]any{"status": "ok"})
}

func (d Deps) ready(w http.ResponseWriter, r *http.Request) {
	checks := map[string]bool{"db": true}
	status := http.StatusOK
	if err := d.DB.Ping(r.Context()); err != nil {
		checks["db"] = false
		status = http.StatusServiceUnavailable
	}
	httpx.JSON(w, status, map[string]any{"status": statusText(status), "checks": checks})
}

func statusText(code int) string {
	if code == http.StatusOK {
		return "ok"
	}
	return "degraded"
}

func notFound(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, http.StatusNotFound, httpx.ErrorBody{Error: httpx.ErrorDetail{
		Code: "not_found", Message: "Resource not found", RequestID: httpx.RequestID(r.Context()),
	}})
}

// allowedOrigins merges the app URL with any explicitly configured origins.
// In development, the common local front-end ports are always permitted so the
// app works whether it is served directly or through the reverse proxy.
func allowedOrigins(cfg *config.Config) []string {
	seen := map[string]bool{}
	var out []string
	add := func(o string) {
		if o == "" || seen[o] {
			return
		}
		seen[o] = true
		out = append(out, o)
	}
	add(cfg.AppURL)
	for _, o := range cfg.CORSAllowedOrigins {
		add(o)
	}
	if !cfg.IsProduction() {
		add("http://localhost:3000")
		add("http://localhost:8090")
		add("http://localhost:3100")
		add("http://127.0.0.1:3000")
	}
	return out
}
