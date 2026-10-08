package wiki

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes wiki endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the wiki handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers wiki endpoints relative to the API router root. The caller must
// already be authenticated.
func (h *Handler) Routes(r chi.Router) {
	r.Get("/projects/{projectId}/wiki/pages", h.listProject)
	r.Post("/projects/{projectId}/wiki/pages", h.createProject)
	r.Get("/workspaces/{workspaceId}/wiki/pages", h.listWorkspace)
	r.Post("/workspaces/{workspaceId}/wiki/pages", h.createWorkspace)
	r.Get("/wiki/pages/{pageId}", h.get)
	r.Patch("/wiki/pages/{pageId}", h.patch)
	r.Delete("/wiki/pages/{pageId}", h.delete)
	r.Get("/wiki/pages/{pageId}/shares", h.listShares)
	r.Post("/wiki/pages/{pageId}/shares", h.createShare)
	r.Delete("/wiki/pages/{pageId}/shares/{shareId}", h.deleteShare)
	r.Get("/search/wiki", h.search)
}

// viewerFor builds the visibility context for the caller in a workspace.
func (h *Handler) viewerFor(r *http.Request, workspaceID string) Viewer {
	userID := auth.UserID(r.Context())
	return Viewer{UserID: userID, IsAdmin: h.checker.IsWorkspaceAdmin(r.Context(), workspaceID, userID)}
}

func (h *Handler) listProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	wsID, err := h.svc.ProjectWorkspace(r.Context(), projectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	tree, err := h.svc.ListTree(r.Context(), wsID, &projectID, h.viewerFor(r, wsID))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": tree})
}

func (h *Handler) listWorkspace(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	tree, err := h.svc.ListTree(r.Context(), wsID, nil, h.viewerFor(r, wsID))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": tree})
}

type createRequest struct {
	Title      string   `json:"title"`
	ParentID   *string  `json:"parent_id"`
	Icon       string   `json:"icon"`
	Body       string   `json:"body"`
	Kind       string   `json:"kind"`
	Tags       []string `json:"tags"`
	Visibility string   `json:"visibility"`
}

func (h *Handler) createProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	wsID, err := h.svc.ProjectWorkspace(r.Context(), projectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	h.create(w, r, wsID, &projectID)
}

func (h *Handler) createWorkspace(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	h.create(w, r, wsID, nil)
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request, wsID string, projectID *string) {
	var req createRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	dto, err := h.svc.Create(r.Context(), auth.UserID(r.Context()), wsID, projectID, CreateInput{
		Title: req.Title, Icon: req.Icon, Body: req.Body, ParentID: req.ParentID,
		Kind: req.Kind, Tags: req.Tags, Visibility: req.Visibility,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto)
}

// authorizePage loads a page, checks scope-appropriate membership and enforces
// visibility. A page the caller cannot see is reported as not found.
func (h *Handler) authorizePage(w http.ResponseWriter, r *http.Request) (*PageDetail, Viewer, bool) {
	pageID := chi.URLParam(r, "pageId")
	wsID, projectID, err := h.svc.Scope(r.Context(), pageID)
	if err != nil {
		httpx.Error(w, r, err)
		return nil, Viewer{}, false
	}
	userID := auth.UserID(r.Context())
	if projectID != nil {
		if err := h.checker.RequireProjectRole(r.Context(), *projectID, userID); err != nil {
			httpx.Error(w, r, err)
			return nil, Viewer{}, false
		}
	} else if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, userID); err != nil {
		httpx.Error(w, r, err)
		return nil, Viewer{}, false
	}
	viewer := Viewer{UserID: userID, IsAdmin: h.checker.IsWorkspaceAdmin(r.Context(), wsID, userID)}
	page, err := h.svc.Get(r.Context(), pageID, viewer)
	if err != nil {
		httpx.Error(w, r, err)
		return nil, Viewer{}, false
	}
	return page, viewer, true
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	page, _, ok := h.authorizePage(w, r)
	if !ok {
		return
	}
	httpx.JSON(w, http.StatusOK, page)
}

type patchRequest struct {
	Title       *string         `json:"title"`
	Body        *string         `json:"body"`
	Icon        *string         `json:"icon"`
	ParentID    *string         `json:"parent_id"`
	IsPublished *bool           `json:"is_published"`
	Kind        *string         `json:"kind"`
	Tags        *[]string       `json:"tags"`
	Visibility  *string         `json:"visibility"`
	ProjectID   json.RawMessage `json:"project_id"`
}

func (h *Handler) patch(w http.ResponseWriter, r *http.Request) {
	page, viewer, ok := h.authorizePage(w, r)
	if !ok {
		return
	}
	var req patchRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	present, target, err := ParseProjectID(req.ProjectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if present && target != nil {
		if err := h.checker.RequireProjectRole(r.Context(), *target, viewer.UserID); err != nil {
			httpx.Error(w, r, err)
			return
		}
	}
	if req.Visibility != nil && !viewer.IsAdmin && (page.Author == nil || page.Author.ID != viewer.UserID) {
		httpx.Error(w, r, apperr.Forbidden("forbidden", "Only the author or a workspace admin can change visibility"))
		return
	}
	dto, err := h.svc.Patch(r.Context(), page.ID, PatchInput{
		Title: req.Title, Body: req.Body, Icon: req.Icon, ParentID: req.ParentID,
		IsPublished: req.IsPublished, Kind: req.Kind, Tags: req.Tags,
		Visibility: req.Visibility, ProjectID: req.ProjectID,
	}, viewer)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto)
}

func (h *Handler) delete(w http.ResponseWriter, r *http.Request) {
	page, _, ok := h.authorizePage(w, r)
	if !ok {
		return
	}
	if err := h.svc.Delete(r.Context(), auth.UserID(r.Context()), page.ID); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

func (h *Handler) listShares(w http.ResponseWriter, r *http.Request) {
	page, viewer, ok := h.authorizePage(w, r)
	if !ok {
		return
	}
	rows, err := h.svc.ListShares(r.Context(), page.ID, viewer)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": rows})
}

func (h *Handler) createShare(w http.ResponseWriter, r *http.Request) {
	page, viewer, ok := h.authorizePage(w, r)
	if !ok {
		return
	}
	var req ShareInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	row, err := h.svc.CreateShare(r.Context(), page.ID, req, viewer)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, row)
}

func (h *Handler) deleteShare(w http.ResponseWriter, r *http.Request) {
	page, viewer, ok := h.authorizePage(w, r)
	if !ok {
		return
	}
	if err := h.svc.DeleteShare(r.Context(), page.ID, chi.URLParam(r, "shareId"), viewer); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

func (h *Handler) search(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	userID := auth.UserID(r.Context())
	var projectID *string
	wsID := r.URL.Query().Get("workspaceId")
	if pid := r.URL.Query().Get("projectId"); pid != "" {
		if err := h.checker.RequireProjectRole(r.Context(), pid, userID); err != nil {
			httpx.Error(w, r, err)
			return
		}
		projectID = &pid
		resolved, err := h.svc.ProjectWorkspace(r.Context(), pid)
		if err != nil {
			httpx.Error(w, r, err)
			return
		}
		wsID = resolved
	}
	if wsID == "" {
		httpx.Error(w, r, apperr.Invalid("missing_scope", "workspaceId or projectId is required"))
		return
	}
	if projectID == nil {
		if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, userID); err != nil {
			httpx.Error(w, r, err)
			return
		}
	}
	rows, err := h.svc.Search(r.Context(), q, wsID, projectID, 20)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": rows})
}
