package issue

import (
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes issue, board, comment and link endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the issue handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers the non-project-scoped issue endpoints, relative to the
// authenticated API base path (e.g. /api/v1):
//
//	POST   /issues/bulk
//	GET    /issues/{issueId}
//	PATCH  /issues/{issueId}
//	DELETE /issues/{issueId}
//	GET    /issues/{issueId}/activity
//	GET    /issues/{issueId}/comments
//	POST   /issues/{issueId}/comments
//	PATCH  /issues/{issueId}/comments/{commentId}
//	DELETE /issues/{issueId}/comments/{commentId}
//	POST   /issues/{issueId}/links
//	DELETE /issues/{issueId}/links/{linkId}
//	POST   /issues/{issueId}/attachments
//	GET    /issues/{issueId}/code-links
//	PATCH  /issues/{issueId}/status
//	PATCH  /issues/{issueId}/position
func (h *Handler) Routes(r chi.Router) {
	r.Post("/issues/bulk", h.bulk)

	r.Get("/issues/{issueId}", h.get)
	r.Patch("/issues/{issueId}", h.update)
	r.Delete("/issues/{issueId}", h.delete)

	r.Get("/issues/{issueId}/activity", h.activity)

	r.Get("/issues/{issueId}/comments", h.listComments)
	r.Post("/issues/{issueId}/comments", h.createComment)
	r.Patch("/issues/{issueId}/comments/{commentId}", h.updateComment)
	r.Delete("/issues/{issueId}/comments/{commentId}", h.deleteComment)

	r.Post("/issues/{issueId}/links", h.createLink)
	r.Delete("/issues/{issueId}/links/{linkId}", h.deleteLink)

	r.Post("/issues/{issueId}/attachments", h.createAttachment)
	r.Get("/issues/{issueId}/code-links", h.codeLinks)

	r.Patch("/issues/{issueId}/status", h.setStatus)
	r.Patch("/issues/{issueId}/position", h.setPosition)
}

// ProjectRoutes registers the project-scoped issue endpoints, relative to the
// authenticated API base path (e.g. /api/v1):
//
//	GET  /projects/{projectId}/issues
//	POST /projects/{projectId}/issues
//	GET  /projects/{projectId}/board
func (h *Handler) ProjectRoutes(r chi.Router) {
	r.Get("/projects/{projectId}/issues", h.list)
	r.Post("/projects/{projectId}/issues", h.create)
	r.Get("/projects/{projectId}/board", h.board)
}

// ---------------------------------------------------------------- helpers ---

func (h *Handler) authorize(w http.ResponseWriter, r *http.Request, projectID string, roles ...string) bool {
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context()), roles...); err != nil {
		httpx.Error(w, r, err)
		return false
	}
	return true
}

func (h *Handler) resolveIssue(w http.ResponseWriter, r *http.Request) (*model.Issue, bool) {
	issue, err := h.svc.Resolve(r.Context(), chi.URLParam(r, "issueId"))
	if err != nil {
		httpx.Error(w, r, err)
		return nil, false
	}
	return issue, true
}

// ---------------------------------------------------------------- issues -----

type issueListResponse struct {
	Data       []IssueSummary `json:"data"`
	NextCursor *string        `json:"next_cursor"`
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if !h.authorize(w, r, projectID) {
		return
	}
	filters, err := ParseFilters(r.URL.Query())
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, next, err := h.svc.ListIssues(r.Context(), projectID, auth.UserID(r.Context()), filters)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, issueListResponse{Data: items, NextCursor: next})
}

type createIssueRequest struct {
	Title       string   `json:"title"`
	Description *string  `json:"description"`
	Type        string   `json:"type"`
	StatusID    string   `json:"status_id"`
	Priority    string   `json:"priority"`
	AssigneeID  *string  `json:"assignee_id"`
	ReporterID  *string  `json:"reporter_id"`
	SprintID    *string  `json:"sprint_id"`
	EpicID      *string  `json:"epic_id"`
	ParentID    *string  `json:"parent_id"`
	StoryPoints *float64 `json:"story_points"`
	Estimate    *float64 `json:"estimate"`
	StartDate   *string  `json:"start_date"`
	DueDate     *string  `json:"due_date"`
	Environment *string  `json:"environment"`
	Labels      []string `json:"labels"`
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if !h.authorize(w, r, projectID, rbac.ProjectMember) {
		return
	}
	var req createIssueRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	detail, err := h.svc.CreateIssue(r.Context(), projectID, auth.UserID(r.Context()), CreateInput{
		Title: req.Title, Description: req.Description, Type: req.Type, StatusID: req.StatusID,
		Priority: req.Priority, AssigneeID: req.AssigneeID, ReporterID: req.ReporterID,
		SprintID: req.SprintID, EpicID: req.EpicID, ParentID: req.ParentID,
		StoryPoints: req.StoryPoints, Estimate: req.Estimate, StartDate: req.StartDate,
		DueDate: req.DueDate, Environment: req.Environment, LabelIDs: req.Labels,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, detail)
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID) {
		return
	}
	detail, err := h.svc.GetIssue(r.Context(), issue.ID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, detail)
}

type updateIssueRequest struct {
	Title       *string   `json:"title"`
	Description *string   `json:"description"`
	Type        *string   `json:"type"`
	StatusID    *string   `json:"status_id"`
	Priority    *string   `json:"priority"`
	AssigneeID  *string   `json:"assignee_id"`
	ReporterID  *string   `json:"reporter_id"`
	SprintID    *string   `json:"sprint_id"`
	EpicID      *string   `json:"epic_id"`
	ParentID    *string   `json:"parent_id"`
	StoryPoints *float64  `json:"story_points"`
	Estimate    *float64  `json:"estimate"`
	StartDate   *string   `json:"start_date"`
	DueDate     *string   `json:"due_date"`
	Environment *string   `json:"environment"`
	Labels      *[]string `json:"labels"`
}

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID, rbac.ProjectMember) {
		return
	}
	var req updateIssueRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	detail, err := h.svc.UpdateIssue(r.Context(), issue.ID, auth.UserID(r.Context()), UpdateInput{
		Title: req.Title, Description: req.Description, Type: req.Type, StatusID: req.StatusID,
		Priority: req.Priority, AssigneeID: req.AssigneeID, ReporterID: req.ReporterID,
		SprintID: req.SprintID, EpicID: req.EpicID, ParentID: req.ParentID,
		StoryPoints: req.StoryPoints, Estimate: req.Estimate, StartDate: req.StartDate,
		DueDate: req.DueDate, Environment: req.Environment, LabelIDs: req.Labels,
	})
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, detail)
}

func (h *Handler) delete(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID, rbac.ProjectManager) {
		return
	}
	if err := h.svc.DeleteIssue(r.Context(), issue.ID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

// ---------------------------------------------------------------- board ------

func (h *Handler) board(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if !h.authorize(w, r, projectID) {
		return
	}
	board, err := h.svc.Board(r.Context(), projectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, board)
}

type setStatusRequest struct {
	StatusID string `json:"status_id"`
}

func (h *Handler) setStatus(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID, rbac.ProjectMember) {
		return
	}
	var req setStatusRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	summary, err := h.svc.SetStatus(r.Context(), issue.ID, auth.UserID(r.Context()), req.StatusID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, summary)
}

type setPositionRequest struct {
	StatusID string  `json:"status_id"`
	BeforeID *string `json:"before_id"`
	AfterID  *string `json:"after_id"`
}

func (h *Handler) setPosition(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID, rbac.ProjectMember) {
		return
	}
	var req setPositionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	summary, err := h.svc.SetPosition(r.Context(), issue.ID, auth.UserID(r.Context()), req.StatusID, req.BeforeID, req.AfterID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, summary)
}

// ---------------------------------------------------------------- bulk -------

type bulkRequest struct {
	IssueIDs []string `json:"issue_ids"`
	Op       string   `json:"op"`
	Value    any      `json:"value"`
}

func (h *Handler) bulk(w http.ResponseWriter, r *http.Request) {
	var req bulkRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	projectID, err := h.svc.BulkProject(r.Context(), req.IssueIDs)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if !h.authorize(w, r, projectID, rbac.ProjectManager) {
		return
	}
	n, err := h.svc.Bulk(r.Context(), auth.UserID(r.Context()), req.Op, req.IssueIDs, req.Value)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"updated": n})
}

// ---------------------------------------------------------------- comments ---

type commentRequest struct {
	Body string `json:"body"`
}

func (h *Handler) listComments(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID) {
		return
	}
	limit := queryInt(r, "limit", 100)
	items, err := h.svc.ListComments(r.Context(), issue.ID, limit)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

func (h *Handler) createComment(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID, rbac.ProjectMember) {
		return
	}
	var req commentRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	comment, err := h.svc.CreateComment(r.Context(), issue.ID, auth.UserID(r.Context()), req.Body)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, comment)
}

func (h *Handler) updateComment(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID) {
		return
	}
	var req commentRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	comment, err := h.svc.UpdateComment(r.Context(), issue.ID, chi.URLParam(r, "commentId"), auth.UserID(r.Context()), req.Body)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, comment)
}

func (h *Handler) deleteComment(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID) {
		return
	}
	if err := h.svc.DeleteComment(r.Context(), issue.ID, chi.URLParam(r, "commentId"), auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

// ---------------------------------------------------------------- links ------

type createLinkRequest struct {
	LinkedIssueID string `json:"linked_issue_id"`
	Relation      string `json:"relation"`
}

func (h *Handler) createLink(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID, rbac.ProjectMember) {
		return
	}
	var req createLinkRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	link, err := h.svc.CreateLink(r.Context(), issue.ID, auth.UserID(r.Context()), req.LinkedIssueID, req.Relation)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, link)
}

func (h *Handler) deleteLink(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID, rbac.ProjectMember) {
		return
	}
	if err := h.svc.DeleteLink(r.Context(), issue.ID, chi.URLParam(r, "linkId"), auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

// ---------------------------------------------------------------- activity ---

func (h *Handler) activity(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID) {
		return
	}
	entries, err := h.svc.Activity(r.Context(), issue.ID, queryInt(r, "limit", 100))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": entries})
}

// ---------------------------------------------------------------- attach -----

type attachmentRequest struct {
	FileID string `json:"file_id"`
}

func (h *Handler) createAttachment(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID, rbac.ProjectMember) {
		return
	}
	var req attachmentRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	attachment, err := h.svc.AddAttachment(r.Context(), issue.ID, auth.UserID(r.Context()), req.FileID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, attachment)
}

func (h *Handler) codeLinks(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.resolveIssue(w, r)
	if !ok {
		return
	}
	if !h.authorize(w, r, issue.ProjectID) {
		return
	}
	links, err := h.svc.CodeLinks(r.Context(), issue.ID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": links})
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
