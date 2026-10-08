package workspace

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes workspace endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the workspace handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers workspace endpoints. The caller must be authenticated.
func (h *Handler) Routes(r chi.Router) {
	r.Get("/workspaces", h.list)
	r.Post("/workspaces", h.create)
	r.Get("/workspaces/{workspaceId}", h.get)
	r.Patch("/workspaces/{workspaceId}", h.update)
	r.Delete("/workspaces/{workspaceId}", h.delete)
	r.Get("/workspaces/{workspaceId}/members", h.listMembers)
	r.Post("/workspaces/{workspaceId}/members/invite", h.invite)
	r.Get("/workspaces/{workspaceId}/invites", h.listInvites)
	r.Delete("/workspaces/{workspaceId}/invites/{inviteId}", h.revokeInvite)
	r.Patch("/workspaces/{workspaceId}/members/{memberId}", h.updateMember)
	r.Delete("/workspaces/{workspaceId}/members/{memberId}", h.removeMember)
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	items, err := h.svc.List(r.Context(), auth.UserID(r.Context()))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

type createRequest struct {
	Name        string `json:"name"`
	Slug        string `json:"slug"`
	Description string `json:"description"`
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	var req createRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	ws, err := h.svc.Create(r.Context(), auth.UserID(r.Context()), req.Name, req.Description, req.Slug)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, ws)
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	role, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	ws, err := h.svc.Get(r.Context(), wsID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, model.WorkspaceDTO{
		ID: ws.ID, Name: ws.Name, Slug: ws.Slug, Description: ws.Description,
		Icon: ws.Icon, OwnerID: ws.OwnerID, Role: role,
		CreatedAt: ws.CreatedAt, UpdatedAt: ws.UpdatedAt,
	})
}

// delete permanently removes a workspace. Only its owner may do this.
func (h *Handler) delete(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleOwner); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if err := h.svc.Delete(r.Context(), wsID); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

type updateRequest struct {
	Name        *string `json:"name"`
	Description *string `json:"description"`
	Icon        *string `json:"icon"`
	Slug        *string `json:"slug"`
}

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req updateRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	fields := map[string]any{}
	if req.Name != nil {
		fields["name"] = *req.Name
	}
	if req.Description != nil {
		fields["description"] = *req.Description
	}
	if req.Icon != nil {
		fields["icon"] = *req.Icon
	}
	if req.Slug != nil {
		fields["slug"] = *req.Slug
	}
	if err := h.svc.Update(r.Context(), wsID, fields); err != nil {
		httpx.Error(w, r, err)
		return
	}
	ws, err := h.svc.Get(r.Context(), wsID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, ws)
}

func (h *Handler) listMembers(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, err := h.svc.ListMembers(r.Context(), wsID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

type inviteRequest struct {
	Email string `json:"email"`
	Role  string `json:"role"`
}

func (h *Handler) invite(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req inviteRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	res, err := h.svc.Invite(r.Context(), wsID, auth.UserID(r.Context()), req.Email, req.Role)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, res)
}

func (h *Handler) listInvites(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, err := h.svc.ListInvites(r.Context(), wsID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

func (h *Handler) revokeInvite(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if err := h.svc.RevokeInvite(r.Context(), wsID, chi.URLParam(r, "inviteId")); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

type memberUpdateRequest struct {
	Role string `json:"role"`
}

func (h *Handler) updateMember(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req memberUpdateRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if err := h.svc.UpdateMemberRole(r.Context(), wsID, chi.URLParam(r, "memberId"), req.Role); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, _ := h.svc.ListMembers(r.Context(), wsID)
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

func (h *Handler) removeMember(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context()), rbac.RoleAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if err := h.svc.RemoveMember(r.Context(), wsID, chi.URLParam(r, "memberId")); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}
