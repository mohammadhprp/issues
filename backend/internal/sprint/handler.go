package sprint

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes sprint endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the sprint handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers sprint endpoints relative to the API router root. The caller must
// already be authenticated.
func (h *Handler) Routes(r chi.Router) {
	r.Get("/projects/{projectId}/sprints", h.list)
	r.Post("/projects/{projectId}/sprints", h.create)

	r.Get("/sprints/{sprintId}", h.get)
	r.Patch("/sprints/{sprintId}", h.patch)
	r.Post("/sprints/{sprintId}/start", h.start)
	r.Post("/sprints/{sprintId}/complete", h.complete)
	r.Post("/sprints/{sprintId}/issues", h.addIssues)
	r.Delete("/sprints/{sprintId}/issues/{issueId}", h.removeIssue)
	r.Get("/sprints/{sprintId}/burndown", h.burndown)
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	items, err := h.svc.List(r.Context(), projectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

type createRequest struct {
	Name      string `json:"name"`
	Goal      string `json:"goal"`
	StartDate string `json:"start_date"`
	EndDate   string `json:"end_date"`
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context()), rbac.ProjectManager); err != nil {
		httpx.Error(w, r, err)
		return
	}
	var req createRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	start, err := parseDate(req.StartDate)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	end, err := parseDate(req.EndDate)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	dto, err := h.svc.Create(r.Context(), auth.UserID(r.Context()), projectID, req.Name, req.Goal, start, end)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto)
}

// authorizeSprint loads the sprint and requires at least the given project role.
func (h *Handler) authorizeSprint(w http.ResponseWriter, r *http.Request, roles ...string) (*SprintDTO, bool) {
	sp, err := h.svc.Get(r.Context(), chi.URLParam(r, "sprintId"))
	if err != nil {
		httpx.Error(w, r, err)
		return nil, false
	}
	if err := h.checker.RequireProjectRole(r.Context(), sp.ProjectID, auth.UserID(r.Context()), roles...); err != nil {
		httpx.Error(w, r, err)
		return nil, false
	}
	return sp, true
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	sp, ok := h.authorizeSprint(w, r)
	if !ok {
		return
	}
	httpx.JSON(w, http.StatusOK, sp)
}

type patchRequest struct {
	Name      *string `json:"name"`
	Goal      *string `json:"goal"`
	StartDate *string `json:"start_date"`
	EndDate   *string `json:"end_date"`
}

func (h *Handler) patch(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.authorizeSprint(w, r, rbac.ProjectManager); !ok {
		return
	}
	var req patchRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	fields := map[string]any{}
	if req.Name != nil {
		fields["name"] = *req.Name
	}
	if req.Goal != nil {
		fields["goal"] = *req.Goal
	}
	if req.StartDate != nil {
		t, err := parseDate(*req.StartDate)
		if err != nil {
			httpx.Error(w, r, err)
			return
		}
		fields["start_date"] = t
	}
	if req.EndDate != nil {
		t, err := parseDate(*req.EndDate)
		if err != nil {
			httpx.Error(w, r, err)
			return
		}
		fields["end_date"] = t
	}
	dto, err := h.svc.Update(r.Context(), auth.UserID(r.Context()), chi.URLParam(r, "sprintId"), fields)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto)
}

type startRequest struct {
	StartDate string `json:"start_date"`
	EndDate   string `json:"end_date"`
}

func (h *Handler) start(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.authorizeSprint(w, r, rbac.ProjectManager); !ok {
		return
	}
	var req startRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	start, err := parseDate(req.StartDate)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	end, err := parseDate(req.EndDate)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if start == nil || end == nil {
		httpx.Error(w, r, apperr.Invalid("missing_dates", "Sprint start and end dates are required"))
		return
	}
	dto, err := h.svc.Start(r.Context(), auth.UserID(r.Context()), chi.URLParam(r, "sprintId"), *start, *end)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto)
}

type completeRequest struct {
	MoveUnfinishedTo string `json:"move_unfinished_to"`
}

func (h *Handler) complete(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.authorizeSprint(w, r, rbac.ProjectManager); !ok {
		return
	}
	var req completeRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	res, err := h.svc.Complete(r.Context(), auth.UserID(r.Context()), chi.URLParam(r, "sprintId"), req.MoveUnfinishedTo)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

type addIssuesRequest struct {
	IssueIDs []string `json:"issue_ids"`
}

func (h *Handler) addIssues(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.authorizeSprint(w, r, rbac.ProjectManager); !ok {
		return
	}
	var req addIssuesRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	dto, err := h.svc.AddIssues(r.Context(), auth.UserID(r.Context()), chi.URLParam(r, "sprintId"), req.IssueIDs)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto)
}

func (h *Handler) removeIssue(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.authorizeSprint(w, r, rbac.ProjectManager); !ok {
		return
	}
	if err := h.svc.RemoveIssue(r.Context(), auth.UserID(r.Context()),
		chi.URLParam(r, "sprintId"), chi.URLParam(r, "issueId")); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

func (h *Handler) burndown(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.authorizeSprint(w, r); !ok {
		return
	}
	bd, err := h.svc.Burndown(r.Context(), chi.URLParam(r, "sprintId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, bd)
}

// parseDate parses a YYYY-MM-DD date, returning (nil, nil) for an empty string.
func parseDate(s string) (*time.Time, error) {
	if s == "" {
		return nil, nil
	}
	t, err := time.Parse("2006-01-02", s)
	if err != nil {
		return nil, apperr.Invalid("invalid_date", "Dates must be formatted as YYYY-MM-DD")
	}
	t = t.UTC()
	return &t, nil
}
