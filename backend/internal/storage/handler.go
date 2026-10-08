package storage

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes storage endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the storage handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers storage endpoints relative to the authenticated API base path:
//
//	POST /storage/presign
//	POST /storage/complete
//	GET  /files/{fileId}/download
func (h *Handler) Routes(r chi.Router) {
	r.Post("/storage/presign", h.presign)
	r.Post("/storage/complete", h.complete)
	r.Get("/files/{fileId}/download", h.download)
}

func (h *Handler) presign(w http.ResponseWriter, r *http.Request) {
	var in PresignInput
	if err := httpx.Decode(r, &in); err != nil {
		httpx.Error(w, r, err)
		return
	}
	uid := auth.UserID(r.Context())
	if in.WorkspaceID == "" && in.EntityType == "issue" && in.EntityID != "" {
		projectID, wsID, err := h.svc.IssueContext(r.Context(), in.EntityID)
		if err != nil {
			httpx.Error(w, r, err)
			return
		}
		in.ProjectID, in.WorkspaceID = projectID, wsID
	}
	if in.WorkspaceID == "" {
		httpx.Error(w, r, apperr.Invalid("invalid_workspace", "workspace_id is required"))
		return
	}
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), in.WorkspaceID, uid); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if in.ProjectID != "" {
		if err := h.checker.RequireProjectRole(r.Context(), in.ProjectID, uid, rbac.ProjectMember); err != nil {
			httpx.Error(w, r, err)
			return
		}
	}
	result, err := h.svc.Presign(r.Context(), uid, in)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, result)
}

type completeRequest struct {
	FileID string `json:"file_id"`
}

func (h *Handler) complete(w http.ResponseWriter, r *http.Request) {
	var req completeRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	file, err := h.svc.GetFile(r.Context(), req.FileID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if !h.authorizeFile(w, r, file.WorkspaceID, file.ProjectID) {
		return
	}
	dto, err := h.svc.Complete(r.Context(), auth.UserID(r.Context()), req.FileID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"file": dto})
}

func (h *Handler) download(w http.ResponseWriter, r *http.Request) {
	fileID := chi.URLParam(r, "fileId")
	file, err := h.svc.GetFile(r.Context(), fileID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if !h.authorizeFile(w, r, file.WorkspaceID, file.ProjectID) {
		return
	}
	url, err := h.svc.DownloadURL(r.Context(), fileID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	http.Redirect(w, r, url, http.StatusFound)
}

func (h *Handler) authorizeFile(w http.ResponseWriter, r *http.Request, workspaceID string, projectID *string) bool {
	uid := auth.UserID(r.Context())
	if projectID != nil && *projectID != "" {
		if err := h.checker.RequireProjectRole(r.Context(), *projectID, uid, rbac.ProjectMember); err != nil {
			httpx.Error(w, r, err)
			return false
		}
		return true
	}
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), workspaceID, uid); err != nil {
		httpx.Error(w, r, err)
		return false
	}
	return true
}
