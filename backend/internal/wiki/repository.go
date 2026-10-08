package wiki

import (
	"context"
	"errors"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"gorm.io/gorm"
)

// Repository is the GORM persistence layer for wiki pages.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the wiki repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// WithTx returns a repository bound to a transaction handle.
func (r *Repository) WithTx(tx *gorm.DB) *Repository { return &Repository{db: tx} }

// UserRef is a lightweight author/editor reference.
type UserRef struct {
	ID        string
	Name      string
	AvatarURL *string
}

// CreatePage inserts a wiki page.
func (r *Repository) CreatePage(ctx context.Context, p *model.WikiPage) error {
	return r.db.WithContext(ctx).Create(p).Error
}

// GetPage loads a wiki page by id, excluding soft-deleted rows.
func (r *Repository) GetPage(ctx context.Context, id string) (*model.WikiPage, error) {
	var p model.WikiPage
	err := r.db.WithContext(ctx).
		Where("id = ? AND deleted_at IS NULL", id).Take(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("wiki_page_not_found", "Wiki page not found")
	}
	return &p, err
}

// ListByProject returns every page in a project.
func (r *Repository) ListByProject(ctx context.Context, projectID string) ([]model.WikiPage, error) {
	var pages []model.WikiPage
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND deleted_at IS NULL", projectID).
		Order("position, title").Find(&pages).Error
	return pages, err
}

// ListWorkspaceRoot returns workspace-level pages (project_id IS NULL).
func (r *Repository) ListWorkspaceRoot(ctx context.Context, workspaceID string) ([]model.WikiPage, error) {
	var pages []model.WikiPage
	err := r.db.WithContext(ctx).
		Where("workspace_id = ? AND project_id IS NULL AND deleted_at IS NULL", workspaceID).
		Order("position, title").Find(&pages).Error
	return pages, err
}

// Children returns the direct children of a page.
func (r *Repository) Children(ctx context.Context, parentID string) ([]model.WikiPage, error) {
	var pages []model.WikiPage
	err := r.db.WithContext(ctx).
		Where("parent_id = ? AND deleted_at IS NULL", parentID).
		Order("position, title").Find(&pages).Error
	return pages, err
}

// UpdatePage applies a partial update.
func (r *Repository) UpdatePage(ctx context.Context, id string, fields map[string]any) error {
	fields["updated_at"] = time.Now().UTC()
	res := r.db.WithContext(ctx).Model(&model.WikiPage{}).Where("id = ?", id).Updates(fields)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("wiki_page_not_found", "Wiki page not found")
	}
	return nil
}

// SoftDelete marks a page deleted without removing its subtree.
func (r *Repository) SoftDelete(ctx context.Context, id string) error {
	res := r.db.WithContext(ctx).Model(&model.WikiPage{}).
		Where("id = ? AND deleted_at IS NULL", id).
		Updates(map[string]any{"deleted_at": time.Now().UTC(), "updated_at": time.Now().UTC()})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("wiki_page_not_found", "Wiki page not found")
	}
	return nil
}

// NextPosition returns the next sibling position (1000-spaced).
func (r *Repository) NextPosition(ctx context.Context, workspaceID string, projectID, parentID *string) (float64, error) {
	var pos float64
	err := r.db.WithContext(ctx).Raw(`
		SELECT COALESCE(MAX(position), 0) + 1000
		  FROM wiki_pages
		 WHERE workspace_id = ?
		   AND project_id IS NOT DISTINCT FROM ?
		   AND parent_id IS NOT DISTINCT FROM ?
		   AND deleted_at IS NULL`, workspaceID, projectID, parentID).Scan(&pos).Error
	return pos, err
}

// ProjectScope resolves the workspace owning a project.
func (r *Repository) ProjectScope(ctx context.Context, projectID string) (string, error) {
	var wsID string
	err := r.db.WithContext(ctx).Raw(
		`SELECT workspace_id FROM projects WHERE id = ? AND deleted_at IS NULL`, projectID).Scan(&wsID).Error
	if err != nil {
		return "", err
	}
	if wsID == "" {
		return "", apperr.NotFound("project_not_found", "Project not found")
	}
	return wsID, nil
}

// UsersByIDs batches author/editor lookups to avoid N+1 queries.
func (r *Repository) UsersByIDs(ctx context.Context, ids []string) (map[string]UserRef, error) {
	out := map[string]UserRef{}
	if len(ids) == 0 {
		return out, nil
	}
	var rows []struct {
		ID        string
		Name      string
		AvatarURL *string
	}
	if err := r.db.WithContext(ctx).Raw(
		`SELECT id, name, avatar_url FROM users WHERE id IN ?`, ids).Scan(&rows).Error; err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.ID] = UserRef{ID: row.ID, Name: row.Name, AvatarURL: row.AvatarURL}
	}
	return out, nil
}

// ListShares returns every share attached to a page.
func (r *Repository) ListShares(ctx context.Context, pageID string) ([]model.WikiPageShare, error) {
	var shares []model.WikiPageShare
	err := r.db.WithContext(ctx).
		Where("page_id = ?", pageID).Order("created_at").Find(&shares).Error
	return shares, err
}

// SharesForPages batches share lookups for a set of pages.
func (r *Repository) SharesForPages(ctx context.Context, pageIDs []string) ([]model.WikiPageShare, error) {
	if len(pageIDs) == 0 {
		return []model.WikiPageShare{}, nil
	}
	var shares []model.WikiPageShare
	err := r.db.WithContext(ctx).
		Where("page_id IN ?", pageIDs).Find(&shares).Error
	return shares, err
}

// ShareRow is a share joined with its subject's display name.
type ShareRow struct {
	ID          string `json:"id"`
	PageID      string `json:"page_id"`
	SubjectType string `json:"subject_type"`
	SubjectID   string `json:"subject_id"`
	Access      string `json:"access"`
	SubjectName string `json:"subject_name"`
}

// ShareRows returns a page's shares with the user or team name resolved.
func (r *Repository) ShareRows(ctx context.Context, pageID string) ([]ShareRow, error) {
	rows := []ShareRow{}
	err := r.db.WithContext(ctx).Raw(`
		SELECT s.id, s.page_id, s.subject_type, s.subject_id, s.access,
		       COALESCE(u.name, t.name, '') AS subject_name
		  FROM wiki_page_shares s
		  LEFT JOIN users u ON s.subject_type = 'user' AND u.id = s.subject_id
		  LEFT JOIN teams t ON s.subject_type = 'team' AND t.id = s.subject_id
		 WHERE s.page_id = ?
		 ORDER BY s.created_at`, pageID).Scan(&rows).Error
	return rows, err
}

// CreateShare inserts a share.
func (r *Repository) CreateShare(ctx context.Context, s *model.WikiPageShare) error {
	return r.db.WithContext(ctx).Create(s).Error
}

// DeleteShare removes a share by id within a page.
func (r *Repository) DeleteShare(ctx context.Context, pageID, shareID string) error {
	res := r.db.WithContext(ctx).
		Where("id = ? AND page_id = ?", shareID, pageID).
		Delete(&model.WikiPageShare{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("share_not_found", "Share not found")
	}
	return nil
}

// UserTeamIDs returns the ids of the teams the user belongs to in a workspace.
func (r *Repository) UserTeamIDs(ctx context.Context, workspaceID, userID string) ([]string, error) {
	var ids []string
	err := r.db.WithContext(ctx).Raw(`
		SELECT tm.team_id
		  FROM team_members tm
		  JOIN teams t ON t.id = tm.team_id
		 WHERE tm.user_id = ? AND t.workspace_id = ?`, userID, workspaceID).Scan(&ids).Error
	return ids, err
}

// UserInWorkspace reports whether the user is an active member of the workspace.
func (r *Repository) UserInWorkspace(ctx context.Context, workspaceID, userID string) (bool, error) {
	var ok bool
	err := r.db.WithContext(ctx).Raw(`
		SELECT EXISTS(SELECT 1 FROM workspace_members
		               WHERE workspace_id = ? AND user_id = ? AND status = 'active')`,
		workspaceID, userID).Scan(&ok).Error
	return ok, err
}

// TeamInWorkspace reports whether the team belongs to the workspace.
func (r *Repository) TeamInWorkspace(ctx context.Context, workspaceID, teamID string) (bool, error) {
	var ok bool
	err := r.db.WithContext(ctx).Raw(
		`SELECT EXISTS(SELECT 1 FROM teams WHERE id = ? AND workspace_id = ?)`,
		teamID, workspaceID).Scan(&ok).Error
	return ok, err
}

// WikiSearchRow is a ranked wiki search hit.
type WikiSearchRow struct {
	ID          string    `json:"id"`
	WorkspaceID string    `json:"workspace_id"`
	ProjectID   *string   `json:"project_id"`
	Title       string    `json:"title"`
	Icon        *string   `json:"icon"`
	ParentID    *string   `json:"parent_id"`
	UpdatedAt   time.Time `json:"updated_at"`
	Rank        float64   `json:"rank"`
}

const wikiSearchSelect = `
	SELECT wp.id, wp.workspace_id, wp.project_id, wp.title, wp.icon, wp.parent_id, wp.updated_at,
	       ts_rank(to_tsvector('english', coalesce(wp.title,'') || ' ' || coalesce(wp.body_text,'')),
	               plainto_tsquery('english', ?)) AS rank
	  FROM wiki_pages wp
	 WHERE wp.deleted_at IS NULL
	   AND wp.workspace_id = ?
	   AND (to_tsvector('english', coalesce(wp.title,'') || ' ' || coalesce(wp.body_text,''))
	        @@ plainto_tsquery('english', ?)
	        OR wp.title ILIKE ?)`

// SearchProject runs full-text search scoped to a project.
func (r *Repository) SearchProject(ctx context.Context, q, workspaceID, projectID string, limit int) ([]WikiSearchRow, error) {
	var rows []WikiSearchRow
	err := r.db.WithContext(ctx).Raw(
		wikiSearchSelect+` AND wp.project_id = ? ORDER BY rank DESC, wp.updated_at DESC LIMIT ?`,
		q, workspaceID, q, LikePattern(q), projectID, limit).Scan(&rows).Error
	return rows, err
}

// SearchWorkspace runs full-text search across a workspace (project and root pages).
func (r *Repository) SearchWorkspace(ctx context.Context, q, workspaceID string, limit int) ([]WikiSearchRow, error) {
	var rows []WikiSearchRow
	err := r.db.WithContext(ctx).Raw(
		wikiSearchSelect+` ORDER BY rank DESC, wp.updated_at DESC LIMIT ?`,
		q, workspaceID, q, LikePattern(q), limit).Scan(&rows).Error
	return rows, err
}
