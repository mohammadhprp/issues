package team

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes team endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the team handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers team endpoints relative to the /api/v1 mount base.
func (h *Handler) Routes(r chi.Router) {
	r.Get("/workspaces/{workspaceId}/teams", h.list)
	r.Post("/workspaces/{workspaceId}/teams", h.create)

	r.Get("/teams/{teamId}", h.get)
	r.Patch("/teams/{teamId}", h.update)
	r.Get("/teams/{teamId}/members", h.listMembers)
	r.Post("/teams/{teamId}/members", h.addMember)
	r.Delete("/teams/{teamId}/members/{memberId}", h.removeMember)
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, err := h.svc.List(r.Context(), wsID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

type createRequest struct {
	Name        string `json:"name"`
	Key         string `json:"key"`
	Description string `json:"description"`
	Icon        string `json:"icon"`
	LeadID      string `json:"lead_id"`
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	uid := auth.UserID(r.Context())
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, uid); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req createRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	t, err := h.svc.Create(r.Context(), uid, wsID, CreateInput{
		Name:        req.Name,
		Key:         req.Key,
		Description: req.Description,
		Icon:        req.Icon,
		LeadID:      req.LeadID,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, t)
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	t, err := h.svc.Get(r.Context(), chi.URLParam(r, "teamId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), t.WorkspaceID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, t)
}

type updateRequest struct {
	Name        *string `json:"name"`
	Key         *string `json:"key"`
	Description *string `json:"description"`
	Icon        *string `json:"icon"`
	LeadID      *string `json:"lead_id"`
}

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	teamID := chi.URLParam(r, "teamId")
	existing, err := h.svc.Get(r.Context(), teamID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), existing.WorkspaceID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req updateRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	t, err := h.svc.Update(r.Context(), teamID, UpdateInput{
		Name:        req.Name,
		Key:         req.Key,
		Description: req.Description,
		Icon:        req.Icon,
		LeadID:      req.LeadID,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, t)
}

type addMemberRequest struct {
	UserID string `json:"user_id"`
	Role   string `json:"role"`
}

func (h *Handler) addMember(w http.ResponseWriter, r *http.Request) {
	teamID := chi.URLParam(r, "teamId")
	existing, err := h.svc.Get(r.Context(), teamID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	uid := auth.UserID(r.Context())
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), existing.WorkspaceID, uid, rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req addMemberRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	m, err := h.svc.AddMember(r.Context(), uid, teamID, req.UserID, req.Role)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, m)
}

func (h *Handler) listMembers(w http.ResponseWriter, r *http.Request) {
	teamID := chi.URLParam(r, "teamId")
	t, err := h.svc.Get(r.Context(), teamID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), t.WorkspaceID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, err := h.svc.ListMembers(r.Context(), teamID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

func (h *Handler) removeMember(w http.ResponseWriter, r *http.Request) {
	teamID := chi.URLParam(r, "teamId")
	existing, err := h.svc.Get(r.Context(), teamID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	uid := auth.UserID(r.Context())
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), existing.WorkspaceID, uid, rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if err := h.svc.RemoveMember(r.Context(), uid, teamID, chi.URLParam(r, "memberId")); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}
