// Package team implements workspace teams and their membership.
package team

import (
	"context"
	"errors"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"gorm.io/gorm"
)

// TeamDTO is the API representation of a team, including its member count.
type TeamDTO struct {
	ID          string    `json:"id"`
	WorkspaceID string    `json:"workspace_id"`
	Name        string    `json:"name"`
	Key         *string   `json:"key"`
	Description *string   `json:"description"`
	Icon        *string   `json:"icon"`
	LeadID      *string   `json:"lead_id"`
	MemberCount int       `json:"member_count"`
	CreatedAt   time.Time `json:"created_at"`
}

// TeamMemberDTO is the API representation of a team member joined with its user.
type TeamMemberDTO struct {
	ID        string    `json:"id"`
	TeamID    string    `json:"team_id"`
	UserID    string    `json:"user_id"`
	Email     string    `json:"email"`
	Name      string    `json:"name"`
	AvatarURL *string   `json:"avatar_url"`
	Role      string    `json:"role"`
	CreatedAt time.Time `json:"created_at"`
}

// Repository is the GORM persistence layer for teams.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Create inserts a team.
func (r *Repository) Create(ctx context.Context, t *model.Team) error {
	return r.db.WithContext(ctx).Create(t).Error
}

// Get loads a team by id.
func (r *Repository) Get(ctx context.Context, id string) (*model.Team, error) {
	var t model.Team
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&t).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("team_not_found", "Team not found")
	}
	return &t, err
}

// Update applies a partial update.
func (r *Repository) Update(ctx context.Context, id string, fields map[string]any) error {
	res := r.db.WithContext(ctx).Model(&model.Team{}).Where("id = ?", id).Updates(fields)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("team_not_found", "Team not found")
	}
	return nil
}

// ListByWorkspace lists teams with their member counts.
func (r *Repository) ListByWorkspace(ctx context.Context, workspaceID string) ([]TeamDTO, error) {
	var out []TeamDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT t.id, t.workspace_id, t.name, t.key, t.description, t.icon, t.lead_id,
		       t.created_at, COUNT(tm.id) AS member_count
		  FROM teams t
		  LEFT JOIN team_members tm ON tm.team_id = t.id
		 WHERE t.workspace_id = ?
		 GROUP BY t.id
		 ORDER BY t.name`, workspaceID).Scan(&out).Error
	return out, err
}

// MemberCount returns the number of members in a team.
func (r *Repository) MemberCount(ctx context.Context, teamID string) (int, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&model.TeamMember{}).
		Where("team_id = ?", teamID).Count(&n).Error
	return int(n), err
}

// KeyExists reports whether a team key is already used in the workspace.
func (r *Repository) KeyExists(ctx context.Context, workspaceID, key string) (bool, error) {
	var exists bool
	err := r.db.WithContext(ctx).Raw(
		`SELECT EXISTS(SELECT 1 FROM teams WHERE workspace_id = ? AND lower(key) = lower(?))`,
		workspaceID, key).Scan(&exists).Error
	return exists, err
}

// AddMember inserts a team membership.
func (r *Repository) AddMember(ctx context.Context, m *model.TeamMember) error {
	return r.db.WithContext(ctx).Create(m).Error
}

// MemberByID loads a team member joined with its user profile.
func (r *Repository) MemberByID(ctx context.Context, teamID, memberID string) (*TeamMemberDTO, error) {
	var out TeamMemberDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT tm.id, tm.team_id, tm.user_id, u.email, u.name, u.avatar_url, tm.role, tm.created_at
		  FROM team_members tm
		  JOIN users u ON u.id = tm.user_id
		 WHERE tm.id = ? AND tm.team_id = ?`, memberID, teamID).Scan(&out).Error
	if err != nil {
		return nil, err
	}
	if out.ID == "" {
		return nil, apperr.NotFound("member_not_found", "Team member not found")
	}
	return &out, nil
}

// MemberByUser loads a membership for a specific user.
func (r *Repository) MemberByUser(ctx context.Context, teamID, userID string) (*model.TeamMember, error) {
	var m model.TeamMember
	err := r.db.WithContext(ctx).Where("team_id = ? AND user_id = ?", teamID, userID).Take(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("member_not_found", "Team member not found")
	}
	return &m, err
}

// ListMembers returns every member of a team joined with their user profile.
func (r *Repository) ListMembers(ctx context.Context, teamID string) ([]TeamMemberDTO, error) {
	var out []TeamMemberDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT tm.id, tm.team_id, tm.user_id, u.email, u.name, u.avatar_url, tm.role, tm.created_at
		  FROM team_members tm
		  JOIN users u ON u.id = tm.user_id
		 WHERE tm.team_id = ?
		 ORDER BY u.name`, teamID).Scan(&out).Error
	return out, err
}

// RemoveMember deletes a team membership scoped to its team.
func (r *Repository) RemoveMember(ctx context.Context, teamID, memberID string) error {
	res := r.db.WithContext(ctx).Where("id = ? AND team_id = ?", memberID, teamID).
		Delete(&model.TeamMember{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("member_not_found", "Team member not found")
	}
	return nil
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
