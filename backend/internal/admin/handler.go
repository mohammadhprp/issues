package admin

import (
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/settings"
)

// Handler exposes the super-admin console endpoints. Every /admin route requires
// an authenticated super admin.
type Handler struct {
	svc *Service
}

// NewHandler builds the admin handler.
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// Routes registers the super-admin console endpoints (all guarded by RequireSuperAdmin).
func (h *Handler) Routes(r chi.Router) {
	r.Group(func(r chi.Router) {
		r.Use(RequireSuperAdmin)
		r.Get("/admin/settings", h.getSettings)
		r.Patch("/admin/settings", h.updateSettings)
		r.Get("/admin/stats", h.stats)
		r.Get("/admin/users", h.listUsers)
		r.Patch("/admin/users/{userId}", h.updateUser)
		r.Get("/admin/workspaces", h.listWorkspaces)
		r.Get("/admin/workspaces/{workspaceId}", h.getWorkspace)
		r.Delete("/admin/workspaces/{workspaceId}", h.deleteWorkspace)
		r.Delete("/admin/workspaces/{workspaceId}/members/{userId}", h.removeMember)
	})
}

// PublicRoutes registers the unauthenticated instance flags used by the login,
// register and workspace-creation screens.
func (h *Handler) PublicRoutes(r chi.Router) {
	r.Get("/auth/config", h.authConfig)
}

func (h *Handler) authConfig(w http.ResponseWriter, r *http.Request) {
	values, err := h.svc.Settings(r.Context())
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, values)
}

func (h *Handler) getSettings(w http.ResponseWriter, r *http.Request) {
	values, err := h.svc.Settings(r.Context())
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, values)
}

func (h *Handler) updateSettings(w http.ResponseWriter, r *http.Request) {
	var req settings.Patch
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	values, err := h.svc.UpdateSettings(r.Context(), auth.UserID(r.Context()), req)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, values)
}

func (h *Handler) stats(w http.ResponseWriter, r *http.Request) {
	stats, err := h.svc.Stats(r.Context())
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, stats)
}

func (h *Handler) listUsers(w http.ResponseWriter, r *http.Request) {
	rows, next, err := h.svc.ListUsers(r.Context(), r.URL.Query().Get("q"), limitParam(r), r.URL.Query().Get("cursor"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": rows, "next_cursor": nullable(next)})
}

func (h *Handler) updateUser(w http.ResponseWriter, r *http.Request) {
	var req UserPatch
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	user, err := h.svc.UpdateUser(r.Context(), auth.UserID(r.Context()), chi.URLParam(r, "userId"), req)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, user)
}

func (h *Handler) listWorkspaces(w http.ResponseWriter, r *http.Request) {
	rows, next, err := h.svc.ListWorkspaces(r.Context(), r.URL.Query().Get("q"), limitParam(r), r.URL.Query().Get("cursor"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": rows, "next_cursor": nullable(next)})
}

func (h *Handler) getWorkspace(w http.ResponseWriter, r *http.Request) {
	detail, err := h.svc.GetWorkspace(r.Context(), chi.URLParam(r, "workspaceId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, detail)
}

func (h *Handler) deleteWorkspace(w http.ResponseWriter, r *http.Request) {
	if err := h.svc.DeleteWorkspace(r.Context(), chi.URLParam(r, "workspaceId")); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

func (h *Handler) removeMember(w http.ResponseWriter, r *http.Request) {
	err := h.svc.RemoveMember(r.Context(), chi.URLParam(r, "workspaceId"), chi.URLParam(r, "userId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

func limitParam(r *http.Request) int {
	if v := r.URL.Query().Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return 0
}

// nullable renders an empty string cursor as JSON null.
func nullable(cursor string) any {
	if cursor == "" {
		return nil
	}
	return cursor
}
