// Package project implements projects, their workflow statuses, labels and members.
package project

import (
	"context"
	"errors"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"gorm.io/gorm"
)

// ProjectDTO is the API representation of a project.
type ProjectDTO struct {
	ID               string    `json:"id"`
	WorkspaceID      string    `json:"workspace_id"`
	Name             string    `json:"name"`
	Key              string    `json:"key"`
	Description      *string   `json:"description"`
	Icon             *string   `json:"icon"`
	LeadID           *string   `json:"lead_id"`
	ProductOwnerID   *string   `json:"product_owner_id"`
	ProjectManagerID *string   `json:"project_manager_id"`
	Status           string    `json:"status"`
	IssueCount       int       `json:"issue_count"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// StatusDTO is the API representation of a project workflow status.
type StatusDTO struct {
	ID         string `json:"id"`
	ProjectID  string `json:"project_id"`
	Name       string `json:"name"`
	Category   string `json:"category"`
	Color      string `json:"color"`
	Position   int    `json:"position"`
	IsDefault  bool   `json:"is_default"`
	IsTerminal bool   `json:"is_terminal"`
}

// LabelDTO is the API representation of a project label.
type LabelDTO struct {
	ID          string  `json:"id"`
	ProjectID   string  `json:"project_id"`
	Name        string  `json:"name"`
	Color       string  `json:"color"`
	Description *string `json:"description"`
}

// ProjectMemberDTO is the API representation of a project member.
type ProjectMemberDTO struct {
	ID        string    `json:"id"`
	ProjectID string    `json:"project_id"`
	UserID    string    `json:"user_id"`
	Email     string    `json:"email"`
	Name      string    `json:"name"`
	AvatarURL *string   `json:"avatar_url"`
	Role      string    `json:"role"`
	CreatedAt time.Time `json:"created_at"`
}

// Repository is the GORM persistence layer for projects.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Create inserts a project.
func (r *Repository) Create(ctx context.Context, p *model.Project) error {
	return r.db.WithContext(ctx).Create(p).Error
}

// Get loads a live project by id.
func (r *Repository) Get(ctx context.Context, id string) (*model.Project, error) {
	var p model.Project
	err := r.db.WithContext(ctx).Where("id = ? AND deleted_at IS NULL", id).Take(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("project_not_found", "Project not found")
	}
	return &p, err
}

// Update applies a partial update to a live project.
func (r *Repository) Update(ctx context.Context, id string, fields map[string]any) error {
	res := r.db.WithContext(ctx).Model(&model.Project{}).
		Where("id = ? AND deleted_at IS NULL", id).Updates(fields)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("project_not_found", "Project not found")
	}
	return nil
}

// SoftDelete marks a project deleted.
func (r *Repository) SoftDelete(ctx context.Context, id string) error {
	res := r.db.WithContext(ctx).Model(&model.Project{}).
		Where("id = ? AND deleted_at IS NULL", id).
		Update("deleted_at", gorm.Expr("now()"))
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("project_not_found", "Project not found")
	}
	return nil
}

// ListByWorkspace lists live projects with their issue counts.
func (r *Repository) ListByWorkspace(ctx context.Context, workspaceID string) ([]ProjectDTO, error) {
	var out []ProjectDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT p.id, p.workspace_id, p.name, p.key, p.description, p.icon, p.lead_id,
		       p.product_owner_id, p.project_manager_id, p.status, p.created_at, p.updated_at,
		       COALESCE(ic.cnt, 0) AS issue_count
		  FROM projects p
		  LEFT JOIN (
		      SELECT project_id, COUNT(*) AS cnt
		        FROM issues
		       WHERE deleted_at IS NULL
		       GROUP BY project_id
		  ) ic ON ic.project_id = p.id
		 WHERE p.workspace_id = ? AND p.deleted_at IS NULL
		 ORDER BY p.name`, workspaceID).Scan(&out).Error
	return out, err
}

// IssueCount returns the number of live issues in a project.
func (r *Repository) IssueCount(ctx context.Context, projectID string) (int, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&model.Issue{}).
		Where("project_id = ? AND deleted_at IS NULL", projectID).Count(&n).Error
	return int(n), err
}

// KeyExists reports whether a project key is used in the workspace (case-insensitive).
func (r *Repository) KeyExists(ctx context.Context, workspaceID, key string) (bool, error) {
	var exists bool
	err := r.db.WithContext(ctx).Raw(
		`SELECT EXISTS(SELECT 1 FROM projects
		                WHERE workspace_id = ? AND upper(key) = upper(?) AND deleted_at IS NULL)`,
		workspaceID, key).Scan(&exists).Error
	return exists, err
}

// ListStatuses returns a project's workflow statuses ordered by position.
func (r *Repository) ListStatuses(ctx context.Context, projectID string) ([]model.ProjectStatus, error) {
	var out []model.ProjectStatus
	err := r.db.WithContext(ctx).Where("project_id = ?", projectID).
		Order("position, name").Find(&out).Error
	return out, err
}

// CreateStatus inserts a workflow status.
func (r *Repository) CreateStatus(ctx context.Context, st *model.ProjectStatus) error {
	return r.db.WithContext(ctx).Create(st).Error
}

// GetStatus loads a status scoped to its project.
func (r *Repository) GetStatus(ctx context.Context, projectID, statusID string) (*model.ProjectStatus, error) {
	var st model.ProjectStatus
	err := r.db.WithContext(ctx).Where("id = ? AND project_id = ?", statusID, projectID).Take(&st).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("status_not_found", "Status not found")
	}
	return &st, err
}

// UpdateStatus applies a partial update scoped to its project.
func (r *Repository) UpdateStatus(ctx context.Context, projectID, statusID string, fields map[string]any) error {
	res := r.db.WithContext(ctx).Model(&model.ProjectStatus{}).
		Where("id = ? AND project_id = ?", statusID, projectID).Updates(fields)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("status_not_found", "Status not found")
	}
	return nil
}

// NextStatusPosition returns the next position after the highest one.
func (r *Repository) NextStatusPosition(ctx context.Context, projectID string) (int, error) {
	var row struct{ Max int }
	err := r.db.WithContext(ctx).Model(&model.ProjectStatus{}).
		Where("project_id = ?", projectID).
		Select("COALESCE(MAX(position), -1) AS max").Scan(&row).Error
	if err != nil {
		return 0, err
	}
	return row.Max + 1, nil
}

// TerminalExists reports whether another terminal status exists for a category.
func (r *Repository) TerminalExists(ctx context.Context, projectID, category, excludeID string) (bool, error) {
	q := r.db.WithContext(ctx).Model(&model.ProjectStatus{}).
		Where("project_id = ? AND category = ? AND is_terminal = true", projectID, category)
	if excludeID != "" {
		q = q.Where("id <> ?", excludeID)
	}
	var n int64
	if err := q.Count(&n).Error; err != nil {
		return false, err
	}
	return n > 0, nil
}

// ListLabels returns a project's labels.
func (r *Repository) ListLabels(ctx context.Context, projectID string) ([]LabelDTO, error) {
	var out []LabelDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT id, project_id, name, color, description
		  FROM project_labels
		 WHERE project_id = ?
		 ORDER BY lower(name)`, projectID).Scan(&out).Error
	return out, err
}

// CreateLabel inserts a project label.
func (r *Repository) CreateLabel(ctx context.Context, l *model.ProjectLabel) error {
	return r.db.WithContext(ctx).Create(l).Error
}

// LabelNameExists reports whether a label name is taken (case-insensitive).
func (r *Repository) LabelNameExists(ctx context.Context, projectID, name string) (bool, error) {
	var exists bool
	err := r.db.WithContext(ctx).Raw(
		`SELECT EXISTS(SELECT 1 FROM project_labels
		                WHERE project_id = ? AND lower(name) = lower(?))`,
		projectID, name).Scan(&exists).Error
	return exists, err
}

// ListMembers lists project members with their user profiles.
func (r *Repository) ListMembers(ctx context.Context, projectID string) ([]ProjectMemberDTO, error) {
	var out []ProjectMemberDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT pm.id, pm.project_id, pm.user_id, u.email, u.name, u.avatar_url, pm.role, pm.created_at
		  FROM project_members pm
		  JOIN users u ON u.id = pm.user_id
		 WHERE pm.project_id = ?
		 ORDER BY u.name`, projectID).Scan(&out).Error
	return out, err
}

// AddMember inserts a project membership.
func (r *Repository) AddMember(ctx context.Context, m *model.ProjectMember) error {
	return r.db.WithContext(ctx).Create(m).Error
}

// MemberByID loads a project member joined with its user profile.
func (r *Repository) MemberByID(ctx context.Context, projectID, memberID string) (*ProjectMemberDTO, error) {
	var out ProjectMemberDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT pm.id, pm.project_id, pm.user_id, u.email, u.name, u.avatar_url, pm.role, pm.created_at
		  FROM project_members pm
		  JOIN users u ON u.id = pm.user_id
		 WHERE pm.id = ? AND pm.project_id = ?`, memberID, projectID).Scan(&out).Error
	if err != nil {
		return nil, err
	}
	if out.ID == "" {
		return nil, apperr.NotFound("member_not_found", "Project member not found")
	}
	return &out, nil
}

// IsWorkspaceMember reports whether a user is an active member of the workspace.
func (r *Repository) IsWorkspaceMember(ctx context.Context, workspaceID, userID string) (bool, error) {
	var exists bool
	err := r.db.WithContext(ctx).Raw(
		`SELECT EXISTS(SELECT 1 FROM workspace_members
		                WHERE workspace_id = ? AND user_id = ? AND status = 'active')`,
		workspaceID, userID).Scan(&exists).Error
	return exists, err
}
