package auth

import (
	"net/http"

	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
)

// Authenticate resolves the session cookie, if present, and attaches the user to
// the request context. Unauthenticated requests continue down the chain.
func Authenticate(svc *Service, cfg *config.Config) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			token := ""
			if c, err := r.Cookie(cfg.SessionCookieName); err == nil && c.Value != "" {
				token = c.Value
			} else if h := r.Header.Get("Authorization"); len(h) > 7 && h[:7] == "Bearer " {
				token = h[7:]
			}
			if token != "" {
				if u, err := svc.UserForToken(r.Context(), token); err == nil {
					r = r.WithContext(WithUser(r.Context(), u))
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

// RequireAuth rejects unauthenticated requests with 401.
func RequireAuth(svc *Service, cfg *config.Config) func(http.Handler) http.Handler {
	authenticate := Authenticate(svc, cfg)
	return func(next http.Handler) http.Handler {
		return authenticate(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if _, ok := UserFrom(r.Context()); !ok {
				httpx.Error(w, r, apperr.Unauthorized("You must be signed in"))
				return
			}
			next.ServeHTTP(w, r)
		}))
	}
}
