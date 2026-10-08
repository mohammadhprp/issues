package integration

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes integration admin endpoints and the public webhook endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the integration handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers authenticated integration endpoints relative to the auth base
// path (e.g. /api/v1):
//
//	GET   /workspaces/{workspaceId}/integrations
//	POST  /workspaces/{workspaceId}/integrations/github/connect
//	POST  /workspaces/{workspaceId}/integrations/gitlab/connect
//	GET   /workspaces/{workspaceId}/integrations/{integrationId}/repositories
//	POST  /workspaces/{workspaceId}/integrations/{integrationId}/repositories/sync
//	POST  /workspaces/{workspaceId}/integrations/{integrationId}/repositories/{repoId}/link
//	GET   /workspaces/{workspaceId}/integrations/{integrationId}/webhooks
//	POST  /integrations/webhooks/{deliveryId}/replay
//	GET   /integrations/github/callback
//	GET   /integrations/gitlab/callback
func (h *Handler) Routes(r chi.Router) {
	r.Get("/workspaces/{workspaceId}/integrations", h.list)
	r.Post("/workspaces/{workspaceId}/integrations/github/connect", h.connectGitHub)
	r.Post("/workspaces/{workspaceId}/integrations/gitlab/connect", h.connectGitLab)
	r.Get("/workspaces/{workspaceId}/integrations/{integrationId}/repositories", h.listRepositories)
	r.Post("/workspaces/{workspaceId}/integrations/{integrationId}/repositories/sync", h.syncRepositories)
	r.Post("/workspaces/{workspaceId}/integrations/{integrationId}/repositories/{repoId}/link", h.linkRepository)
	r.Get("/workspaces/{workspaceId}/integrations/{integrationId}/webhooks", h.webhookHealth)
	r.Post("/integrations/webhooks/{deliveryId}/replay", h.replay)
	r.Get("/integrations/github/callback", h.githubCallback)
	r.Get("/integrations/gitlab/callback", h.gitlabCallback)
}

// PublicRoutes registers the unauthenticated webhook endpoints.
func (h *Handler) PublicRoutes(r chi.Router) {
	r.Post("/integrations/github/webhook", h.githubWebhook)
	r.Post("/integrations/gitlab/webhook", h.gitlabWebhook)
}

// ------------------------------------------------------------------- helpers

func (h *Handler) requireMember(w http.ResponseWriter, r *http.Request) (string, bool) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return "", false
	}
	return wsID, true
}

func (h *Handler) requireAdmin(w http.ResponseWriter, r *http.Request) (string, bool) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return "", false
	}
	return wsID, true
}

// -------------------------------------------------------------------- admin

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	wsID, ok := h.requireMember(w, r)
	if !ok {
		return
	}
	items, err := h.svc.ListIntegrations(r.Context(), wsID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

func (h *Handler) connectGitHub(w http.ResponseWriter, r *http.Request) {
	wsID, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var req ConnectGitHubInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	dto, err := h.svc.ConnectGitHub(r.Context(), wsID, auth.UserID(r.Context()), req)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto)
}

func (h *Handler) connectGitLab(w http.ResponseWriter, r *http.Request) {
	wsID, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var req ConnectGitLabInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	dto, err := h.svc.ConnectGitLab(r.Context(), wsID, auth.UserID(r.Context()), req)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto)
}

func (h *Handler) listRepositories(w http.ResponseWriter, r *http.Request) {
	wsID, ok := h.requireMember(w, r)
	if !ok {
		return
	}
	items, err := h.svc.ListRepositories(r.Context(), wsID, chi.URLParam(r, "integrationId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

func (h *Handler) syncRepositories(w http.ResponseWriter, r *http.Request) {
	wsID, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	items, err := h.svc.SyncRepositories(r.Context(), wsID, chi.URLParam(r, "integrationId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

func (h *Handler) linkRepository(w http.ResponseWriter, r *http.Request) {
	wsID, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var req LinkRepositoryInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	repo, err := h.svc.LinkRepository(r.Context(), wsID, chi.URLParam(r, "integrationId"), chi.URLParam(r, "repoId"), req.ProjectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, repo)
}

func (h *Handler) webhookHealth(w http.ResponseWriter, r *http.Request) {
	wsID, ok := h.requireMember(w, r)
	if !ok {
		return
	}
	health, err := h.svc.WebhookHealth(r.Context(), wsID, chi.URLParam(r, "integrationId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, health)
}

func (h *Handler) replay(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	provider, err := h.svc.DeliveryProvider(r.Context(), chi.URLParam(r, "deliveryId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	integrations, err := h.svc.IntegrationsByProvider(r.Context(), provider)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	authorized := false
	wsID := ""
	for _, ig := range integrations {
		if h.checker.IsWorkspaceAdmin(r.Context(), ig.WorkspaceID, uid) {
			authorized = true
			wsID = ig.WorkspaceID
			break
		}
	}
	if !authorized {
		httpx.Error(w, r, apperr.Forbidden("insufficient_role", "You do not have permission to perform this action"))
		return
	}
	if err := h.svc.ReplayWebhook(r.Context(), wsID, chi.URLParam(r, "deliveryId")); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusAccepted, map[string]any{"status": "queued"})
}

func (h *Handler) githubCallback(w http.ResponseWriter, r *http.Request) {
	httpx.Error(w, r, apperr.New("oauth_callback_unavailable",
		"GitHub OAuth callbacks are not enabled; connect with an installation id instead", http.StatusNotImplemented))
}

func (h *Handler) gitlabCallback(w http.ResponseWriter, r *http.Request) {
	httpx.Error(w, r, apperr.New("oauth_callback_unavailable",
		"GitLab OAuth callbacks are not enabled; connect with an access token instead", http.StatusNotImplemented))
}

// ------------------------------------------------------------------ webhooks

func (h *Handler) githubWebhook(w http.ResponseWriter, r *http.Request) {
	body, err := readWebhookBody(r)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	res, err := h.svc.IngestGitHubWebhook(r.Context(), r.Header, body)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, res.Status, map[string]any{"status": "received", "delivery_id": res.DeliveryID})
}

func (h *Handler) gitlabWebhook(w http.ResponseWriter, r *http.Request) {
	body, err := readWebhookBody(r)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	res, err := h.svc.IngestGitLabWebhook(r.Context(), r.Header, body)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, res.Status, map[string]any{"status": "received", "delivery_id": res.DeliveryID})
}
