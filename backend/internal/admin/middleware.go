package admin

import (
	"net/http"

	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
)

// RequireSuperAdmin rejects any request whose user is not a platform super admin.
// It assumes RequireAuth has already run (the admin routes are registered inside
// the authenticated router group).
func RequireSuperAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		u, ok := auth.UserFrom(r.Context())
		if !ok {
			httpx.Error(w, r, apperr.Unauthorized("You must be signed in"))
			return
		}
		if !u.IsSuperAdmin {
			httpx.Error(w, r, apperr.Forbidden("forbidden", "Super admin access required"))
			return
		}
		next.ServeHTTP(w, r)
	})
}
