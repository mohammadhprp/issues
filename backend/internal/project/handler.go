package project

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes project endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the project handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers project endpoints relative to the /api/v1 mount base.
func (h *Handler) Routes(r chi.Router) {
	r.Get("/workspaces/{workspaceId}/projects", h.list)
	r.Post("/workspaces/{workspaceId}/projects", h.create)

	r.Get("/projects/{projectId}", h.get)
	r.Patch("/projects/{projectId}", h.update)
	r.Delete("/projects/{projectId}", h.delete)

	r.Get("/projects/{projectId}/statuses", h.listStatuses)
	r.Post("/projects/{projectId}/statuses", h.createStatus)
	r.Put("/projects/{projectId}/statuses/order", h.reorderStatuses)
	r.Patch("/projects/{projectId}/statuses/{statusId}", h.updateStatus)

	r.Get("/projects/{projectId}/labels", h.listLabels)
	r.Post("/projects/{projectId}/labels", h.createLabel)

	r.Get("/projects/{projectId}/members", h.listMembers)
	r.Post("/projects/{projectId}/members", h.addMember)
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
	Name           string `json:"name"`
	Key            string `json:"key"`
	Description    string `json:"description"`
	Icon           string `json:"icon"`
	LeadID         string `json:"lead_id"`
	ProductOwnerID string `json:"product_owner_id"`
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
	p, err := h.svc.Create(r.Context(), uid, wsID, CreateInput{
		Name:           req.Name,
		Key:            req.Key,
		Description:    req.Description,
		Icon:           req.Icon,
		LeadID:         req.LeadID,
		ProductOwnerID: req.ProductOwnerID,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, p)
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	p, err := h.svc.Get(r.Context(), projectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, p)
}

type updateRequest struct {
	Name             *string `json:"name"`
	Key              *string `json:"key"`
	Description      *string `json:"description"`
	Icon             *string `json:"icon"`
	LeadID           *string `json:"lead_id"`
	ProductOwnerID   *string `json:"product_owner_id"`
	ProjectManagerID *string `json:"project_manager_id"`
	Status           *string `json:"status"`
}

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	uid := auth.UserID(r.Context())
	if err := h.checker.RequireProjectRole(r.Context(), projectID, uid, rbac.ProjectAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req updateRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	p, err := h.svc.Update(r.Context(), uid, projectID, UpdateInput{
		Name:             req.Name,
		Key:              req.Key,
		Description:      req.Description,
		Icon:             req.Icon,
		LeadID:           req.LeadID,
		ProductOwnerID:   req.ProductOwnerID,
		ProjectManagerID: req.ProjectManagerID,
		Status:           req.Status,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, p)
}

func (h *Handler) delete(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	uid := auth.UserID(r.Context())
	if err := h.checker.RequireProjectRole(r.Context(), projectID, uid, rbac.ProjectAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if err := h.svc.Delete(r.Context(), uid, projectID); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

func (h *Handler) listStatuses(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, err := h.svc.ListStatuses(r.Context(), projectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

type createStatusRequest struct {
	Name     string `json:"name"`
	Category string `json:"category"`
	Color    string `json:"color"`
	Position *int   `json:"position"`
}

func (h *Handler) createStatus(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context()), rbac.ProjectAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req createStatusRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	st, err := h.svc.CreateStatus(r.Context(), projectID, CreateStatusInput{
		Name:     req.Name,
		Category: req.Category,
		Color:    req.Color,
		Position: req.Position,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, st)
}

type updateStatusRequest struct {
	Name       *string `json:"name"`
	Category   *string `json:"category"`
	Color      *string `json:"color"`
	Position   *int    `json:"position"`
	IsDefault  *bool   `json:"is_default"`
	IsTerminal *bool   `json:"is_terminal"`
}

func (h *Handler) updateStatus(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context()), rbac.ProjectAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req updateStatusRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	st, err := h.svc.UpdateStatus(r.Context(), projectID, chi.URLParam(r, "statusId"), UpdateStatusInput{
		Name:       req.Name,
		Category:   req.Category,
		Color:      req.Color,
		Position:   req.Position,
		IsDefault:  req.IsDefault,
		IsTerminal: req.IsTerminal,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, st)
}

type reorderStatusesRequest struct {
	StatusIDs []string `json:"status_ids"`
}

func (h *Handler) reorderStatuses(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context()), rbac.ProjectAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req reorderStatusesRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, err := h.svc.ReorderStatuses(r.Context(), projectID, req.StatusIDs)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

func (h *Handler) listLabels(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, err := h.svc.ListLabels(r.Context(), projectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

type createLabelRequest struct {
	Name        string `json:"name"`
	Color       string `json:"color"`
	Description string `json:"description"`
}

func (h *Handler) createLabel(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context()), rbac.ProjectAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req createLabelRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	l, err := h.svc.CreateLabel(r.Context(), projectID, CreateLabelInput{
		Name:        req.Name,
		Color:       req.Color,
		Description: req.Description,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, l)
}

func (h *Handler) listMembers(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, err := h.svc.ListMembers(r.Context(), projectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

type addMemberRequest struct {
	UserID string `json:"user_id"`
	Role   string `json:"role"`
}

func (h *Handler) addMember(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	uid := auth.UserID(r.Context())
	if err := h.checker.RequireProjectRole(r.Context(), projectID, uid, rbac.ProjectAdmin); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req addMemberRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	m, err := h.svc.AddMember(r.Context(), uid, projectID, req.UserID, req.Role)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, m)
}
