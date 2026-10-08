package search

import (
	"context"
	"strings"
	"time"

	"gorm.io/gorm"
)

// Repository is the data-access layer for global search. It is intentionally small:
// each entity is searched with a single membership-scoped query, never an N+1 loop.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the search repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Service implements global search across issues, projects, teams and wiki pages for
// the workspaces the authenticated user belongs to (spec §21).
type Service struct {
	repo *Repository
}

// NewService builds the search service.
func NewService(db *gorm.DB) *Service { return &Service{repo: NewRepository(db)} }

// StatusRef is a lightweight status reference attached to issue results.
type StatusRef struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Category string `json:"category"`
	Color    string `json:"color"`
}

// IssueResult is an IssueSummary-ish search hit.
type IssueResult struct {
	ID            string     `json:"id"`
	Key           string     `json:"key"`
	Number        int64      `json:"number"`
	ProjectID     string     `json:"project_id"`
	ProjectKey    string     `json:"project_key"`
	WorkspaceSlug string     `json:"workspace_slug"`
	Title         string     `json:"title"`
	Type          string     `json:"type"`
	Priority      string     `json:"priority"`
	StoryPoints   *float64   `json:"story_points"`
	SprintID      *string    `json:"sprint_id"`
	EpicID        *string    `json:"epic_id"`
	Status        *StatusRef `json:"status"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// ProjectResult is a project search hit.
type ProjectResult struct {
	ID            string  `json:"id"`
	WorkspaceID   string  `json:"workspace_id"`
	WorkspaceSlug string  `json:"workspace_slug"`
	Name          string  `json:"name"`
	Key           string  `json:"key"`
	Description   *string `json:"description"`
	Icon          *string `json:"icon"`
}

// TeamResult is a team search hit.
type TeamResult struct {
	ID            string  `json:"id"`
	WorkspaceID   string  `json:"workspace_id"`
	WorkspaceSlug string  `json:"workspace_slug"`
	Name          string  `json:"name"`
	Key           *string `json:"key"`
	Icon          *string `json:"icon"`
}

// WikiResult is a wiki page search hit.
type WikiResult struct {
	ID            string    `json:"id"`
	WorkspaceID   string    `json:"workspace_id"`
	WorkspaceSlug string    `json:"workspace_slug"`
	ProjectID     *string   `json:"project_id"`
	Title         string    `json:"title"`
	Icon          *string   `json:"icon"`
	ParentID      *string   `json:"parent_id"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// Results is the grouped global search response.
type Results struct {
	Issues   []IssueResult   `json:"issues"`
	Projects []ProjectResult `json:"projects"`
	Teams    []TeamResult    `json:"teams"`
	Wiki     []WikiResult    `json:"wiki"`
}

// AllTypes lists the searchable entity types.
var AllTypes = []string{"issue", "project", "team", "wiki"}

// Search runs the requested entity searches for a user.
func (s *Service) Search(ctx context.Context, userID, q string, types []string, limit int) (*Results, error) {
	res := &Results{
		Issues:   []IssueResult{},
		Projects: []ProjectResult{},
		Teams:    []TeamResult{},
		Wiki:     []WikiResult{},
	}
	q = strings.TrimSpace(q)
	if q == "" {
		return res, nil
	}
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	types = ParseTypes(strings.Join(types, ","))
	like := EscapeLike(q)

	if HasType(types, "issue") {
		rows, err := s.repo.searchIssues(ctx, userID, q, like, limit)
		if err != nil {
			return nil, err
		}
		for _, r := range rows {
			res.Issues = append(res.Issues, IssueResult{
				ID: r.ID, Key: r.Key, Number: r.Number, ProjectID: r.ProjectID,
				ProjectKey: r.ProjectKey, WorkspaceSlug: r.WorkspaceSlug,
				Title: r.Title, Type: r.Type, Priority: r.Priority,
				StoryPoints: r.StoryPoints, SprintID: r.SprintID, EpicID: r.EpicID,
				Status:    &StatusRef{ID: r.StatusID, Name: r.StatusName, Category: r.StatusCategory, Color: r.StatusColor},
				UpdatedAt: r.UpdatedAt,
			})
		}
	}
	if HasType(types, "project") {
		rows, err := s.repo.searchProjects(ctx, userID, q, like, limit)
		if err != nil {
			return nil, err
		}
		res.Projects = rows
	}
	if HasType(types, "team") {
		rows, err := s.repo.searchTeams(ctx, userID, q, like, limit)
		if err != nil {
			return nil, err
		}
		res.Teams = rows
	}
	if HasType(types, "wiki") {
		rows, err := s.repo.searchWiki(ctx, userID, q, like, limit)
		if err != nil {
			return nil, err
		}
		res.Wiki = rows
	}
	return res, nil
}

type issueRow struct {
	ID             string
	Key            string
	Number         int64
	ProjectID      string
	ProjectKey     string
	WorkspaceSlug  string
	Title          string
	Type           string
	Priority       string
	StoryPoints    *float64
	SprintID       *string
	EpicID         *string
	UpdatedAt      time.Time
	StatusID       string
	StatusName     string
	StatusCategory string
	StatusColor    string
	Rank           float64
}

func (r *Repository) searchIssues(ctx context.Context, userID, q, like string, limit int) ([]issueRow, error) {
	var rows []issueRow
	err := r.db.WithContext(ctx).Raw(`
		SELECT i.id, i.key, i.number, i.project_id, p.key AS project_key, w.slug AS workspace_slug,
		       i.title, i.type, i.priority,
		       i.story_points, i.sprint_id, i.epic_id, i.updated_at,
		       ps.id AS status_id, ps.name AS status_name, ps.category AS status_category,
		       ps.color AS status_color,
		       ts_rank(to_tsvector('english', coalesce(i.title,'') || ' ' || coalesce(i.description_text,'')),
		               plainto_tsquery('english', ?)) AS rank
		  FROM issues i
		  JOIN workspaces w ON w.id = i.workspace_id
		  JOIN projects p ON p.id = i.project_id
		  JOIN workspace_members wm
		    ON wm.workspace_id = i.workspace_id AND wm.user_id = ? AND wm.status = 'active'
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE i.deleted_at IS NULL
		   AND (i.key ILIKE ? OR i.title ILIKE ?
		        OR to_tsvector('english', coalesce(i.title,'') || ' ' || coalesce(i.description_text,''))
		           @@ plainto_tsquery('english', ?))
		 ORDER BY rank DESC, i.updated_at DESC
		 LIMIT ?`, q, userID, like, like, q, limit).Scan(&rows).Error
	return rows, err
}

func (r *Repository) searchProjects(ctx context.Context, userID, q, like string, limit int) ([]ProjectResult, error) {
	var rows []ProjectResult
	err := r.db.WithContext(ctx).Raw(`
		SELECT p.id, p.workspace_id, w.slug AS workspace_slug, p.name, p.key, p.description, p.icon
		  FROM projects p
		  JOIN workspaces w ON w.id = p.workspace_id
		  JOIN workspace_members wm
		    ON wm.workspace_id = p.workspace_id AND wm.user_id = ? AND wm.status = 'active'
		 WHERE p.deleted_at IS NULL
		   AND (p.name ILIKE ? OR p.key ILIKE ? OR p.name % ?)
		 ORDER BY similarity(p.name, ?) DESC, p.name
		 LIMIT ?`, userID, like, like, q, q, limit).Scan(&rows).Error
	return rows, err
}

func (r *Repository) searchTeams(ctx context.Context, userID, q, like string, limit int) ([]TeamResult, error) {
	var rows []TeamResult
	err := r.db.WithContext(ctx).Raw(`
		SELECT t.id, t.workspace_id, w.slug AS workspace_slug, t.name, t.key, t.icon
		  FROM teams t
		  JOIN workspaces w ON w.id = t.workspace_id
		  JOIN workspace_members wm
		    ON wm.workspace_id = t.workspace_id AND wm.user_id = ? AND wm.status = 'active'
		 WHERE t.name ILIKE ? OR t.key ILIKE ? OR t.name % ?
		 ORDER BY similarity(t.name, ?) DESC, t.name
		 LIMIT ?`, userID, like, like, q, q, limit).Scan(&rows).Error
	return rows, err
}

func (r *Repository) searchWiki(ctx context.Context, userID, q, like string, limit int) ([]WikiResult, error) {
	var rows []WikiResult
	err := r.db.WithContext(ctx).Raw(`
		SELECT wp.id, wp.workspace_id, w.slug AS workspace_slug, wp.project_id, wp.title, wp.icon, wp.parent_id, wp.updated_at
		  FROM wiki_pages wp
		  JOIN workspaces w ON w.id = wp.workspace_id
		  JOIN workspace_members wm
		    ON wm.workspace_id = wp.workspace_id AND wm.user_id = ? AND wm.status = 'active'
		 WHERE wp.deleted_at IS NULL
		   AND (to_tsvector('english', coalesce(wp.title,'') || ' ' || coalesce(wp.body_text,''))
		        @@ plainto_tsquery('english', ?)
		        OR wp.title ILIKE ?)
		 ORDER BY ts_rank(to_tsvector('english', coalesce(wp.title,'') || ' ' || coalesce(wp.body_text,'')),
		                  plainto_tsquery('english', ?)) DESC, wp.updated_at DESC
		 LIMIT ?`, userID, q, like, q, limit).Scan(&rows).Error
	return rows, err
}

// ParseTypes normalizes a comma-separated type filter, defaulting to every type.
func ParseTypes(raw string) []string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return append([]string(nil), AllTypes...)
	}
	seen := map[string]struct{}{}
	var out []string
	for _, part := range strings.Split(raw, ",") {
		t := strings.ToLower(strings.TrimSpace(part))
		if !HasType(AllTypes, t) {
			continue
		}
		if _, ok := seen[t]; ok {
			continue
		}
		seen[t] = struct{}{}
		out = append(out, t)
	}
	if len(out) == 0 {
		return append([]string(nil), AllTypes...)
	}
	return out
}

// HasType reports whether want is present in the normalized type list.
func HasType(types []string, want string) bool {
	for _, t := range types {
		if t == want {
			return true
		}
	}
	return false
}

// EscapeLike escapes LIKE wildcards so user input cannot broaden a pattern.
func EscapeLike(q string) string {
	q = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(q)
	return "%" + q + "%"
}
