package notification

import (
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes notification, preference and SMTP endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the notification handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers notification endpoints relative to the authenticated API base
// path (e.g. /api/v1):
//
//	GET   /notifications
//	POST  /notifications/{id}/read
//	POST  /notifications/read-all
//	GET   /notification-preferences
//	PATCH /notification-preferences
//	GET   /workspaces/{workspaceId}/smtp
//	PUT   /workspaces/{workspaceId}/smtp
//	POST  /workspaces/{workspaceId}/smtp/test
func (h *Handler) Routes(r chi.Router) {
	r.Get("/notifications", h.list)
	r.Post("/notifications/read-all", h.markAllRead)
	r.Post("/notifications/{id}/read", h.markRead)

	r.Get("/notification-preferences", h.listPreferences)
	r.Patch("/notification-preferences", h.updatePreference)

	r.Get("/workspaces/{workspaceId}/smtp", h.getSMTP)
	r.Put("/workspaces/{workspaceId}/smtp", h.updateSMTP)
	r.Post("/workspaces/{workspaceId}/smtp/test", h.testSMTP)
}
func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	unread := r.URL.Query().Get("unread") == "true"
	limit := queryInt(r, "limit", 30)
	workspaceID := r.URL.Query().Get("workspace_id")
	items, next, err := h.svc.List(r.Context(), auth.UserID(r.Context()), workspaceID, unread, limit, r.URL.Query().Get("cursor"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items, "next_cursor": next})
}

func (h *Handler) markRead(w http.ResponseWriter, r *http.Request) {
	if err := h.svc.MarkRead(r.Context(), auth.UserID(r.Context()), chi.URLParam(r, "id")); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"status": "ok"})
}

func (h *Handler) markAllRead(w http.ResponseWriter, r *http.Request) {
	n, err := h.svc.MarkAllRead(r.Context(), auth.UserID(r.Context()))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"updated": n})
}

func (h *Handler) listPreferences(w http.ResponseWriter, r *http.Request) {
	prefs, err := h.svc.Preferences(r.Context(), auth.UserID(r.Context()))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, prefs)
}

type preferenceRequest struct {
	EventType string `json:"event_type"`
	InApp     *bool  `json:"in_app"`
	Email     *bool  `json:"email"`
}

func (h *Handler) updatePreference(w http.ResponseWriter, r *http.Request) {
	var req preferenceRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if _, err := h.svc.UpdatePreference(r.Context(), auth.UserID(r.Context()), req.EventType, req.InApp, req.Email); err != nil {
		httpx.Error(w, r, err)
		return
	}
	prefs, err := h.svc.Preferences(r.Context(), auth.UserID(r.Context()))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, prefs)
}

// -------------------------------------------------------------------- smtp ---

func (h *Handler) requireAdmin(w http.ResponseWriter, r *http.Request) bool {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return false
	}
	return true
}

func (h *Handler) getSMTP(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	view, err := h.svc.GetSMTP(r.Context(), chi.URLParam(r, "workspaceId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, view)
}

type smtpRequest struct {
	Host      string `json:"host"`
	Port      int    `json:"port"`
	Username  string `json:"username"`
	Password  string `json:"password"`
	FromEmail string `json:"from_email"`
	FromName  string `json:"from_name"`
	ReplyTo   string `json:"reply_to"`
	TLS       string `json:"tls"`
}

func (h *Handler) updateSMTP(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	wsID := chi.URLParam(r, "workspaceId")
	var req smtpRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	err := h.svc.UpdateSMTP(r.Context(), wsID, SMTPInput{
		Host: req.Host, Port: req.Port, Username: req.Username, Password: req.Password,
		FromEmail: req.FromEmail, FromName: req.FromName, ReplyTo: req.ReplyTo, TLS: req.TLS,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	view, err := h.svc.GetSMTP(r.Context(), wsID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, view)
}

type smtpTestRequest struct {
	To string `json:"to"`
}

func (h *Handler) testSMTP(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	var req smtpTestRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if err := h.svc.SendTestEmail(r.Context(), chi.URLParam(r, "workspaceId"), req.To); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"status": "sent"})
}

func queryInt(r *http.Request, key string, def int) int {
	raw := r.URL.Query().Get(key)
	if raw == "" {
		return def
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n <= 0 {
		return def
	}
	return n
}
