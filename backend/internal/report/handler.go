package report

import (
	"encoding/csv"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
	"github.com/mohammadhprp/issues/internal/rbac"
)

// Handler exposes reporting endpoints.
type Handler struct {
	svc     *Service
	checker *rbac.Checker
}

// NewHandler builds the report handler.
func NewHandler(svc *Service, checker *rbac.Checker) *Handler {
	return &Handler{svc: svc, checker: checker}
}

// Routes registers reporting endpoints relative to the API router root. The caller
// must already be authenticated.
func (h *Handler) Routes(r chi.Router) {
	r.Get("/projects/{projectId}/reports/overview", h.overview)
	r.Get("/projects/{projectId}/reports/sprints/{sprintId}", h.sprint)
	r.Get("/projects/{projectId}/reports/team", h.team)
	r.Get("/projects/{projectId}/reports/epics", h.epics)
	r.Get("/workspaces/{workspaceId}/reports/overview", h.workspaceOverview)
}

func (h *Handler) overview(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	rng, err := parseRange(r)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	ov, err := h.svc.Overview(r.Context(), projectID, rng)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if isCSV(r) {
		writeCSV(w, CSVOverview(ov))
		return
	}
	httpx.JSON(w, http.StatusOK, ov)
}

func (h *Handler) sprint(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	rep, err := h.svc.SprintReport(r.Context(), projectID, chi.URLParam(r, "sprintId"))
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if isCSV(r) {
		writeCSV(w, CSVSprint(rep))
		return
	}
	httpx.JSON(w, http.StatusOK, rep)
}

func (h *Handler) team(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	// Team execution data requires Project Manager or above.
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context()), rbac.ProjectManager); err != nil {
		httpx.Error(w, r, err)
		return
	}
	rng, err := parseRange(r)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	rep, err := h.svc.Team(r.Context(), projectID, rng)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if isCSV(r) {
		writeCSV(w, CSVTeam(rep))
		return
	}
	httpx.JSON(w, http.StatusOK, rep)
}

func (h *Handler) epics(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := h.checker.RequireProjectRole(r.Context(), projectID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	rep, err := h.svc.Epics(r.Context(), projectID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if isCSV(r) {
		writeCSV(w, CSVEpics(rep))
		return
	}
	httpx.JSON(w, http.StatusOK, rep)
}

func (h *Handler) workspaceOverview(w http.ResponseWriter, r *http.Request) {
	wsID := chi.URLParam(r, "workspaceId")
	if _, err := h.checker.RequireWorkspaceRole(r.Context(), wsID, auth.UserID(r.Context())); err != nil {
		httpx.Error(w, r, err)
		return
	}
	rep, err := h.svc.WorkspaceOverview(r.Context(), wsID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	if isCSV(r) {
		writeCSV(w, CSVWorkspace(rep))
		return
	}
	httpx.JSON(w, http.StatusOK, rep)
}

func parseRange(r *http.Request) (DateRange, error) {
	q := r.URL.Query()
	return ParseRange(q.Get("range"), q.Get("from"), q.Get("to"), time.Now().UTC())
}

func isCSV(r *http.Request) bool {
	return r.URL.Query().Get("format") == "csv"
}

func writeCSV(w http.ResponseWriter, table CSVTable) {
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	cw := csv.NewWriter(w)
	_ = cw.Write(table.Headers)
	_ = cw.WriteAll(table.Rows)
	cw.Flush()
}
