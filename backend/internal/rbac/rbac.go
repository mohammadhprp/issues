// Package rbac enforces permission checks on the backend. Frontend hiding is UX only.
package rbac

import (
	"context"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"gorm.io/gorm"
)

// Workspace roles.
const (
	RoleOwner  = "owner"
	RoleAdmin  = "admin"
	RoleMember = "member"
)

// Project roles.
const (
	ProjectAdmin        = "admin"
	ProjectManager      = "manager"
	ProjectProductOwner = "product_owner"
	ProjectMember       = "member"
)

var workspaceRank = map[string]int{RoleOwner: 3, RoleAdmin: 2, RoleMember: 1}

var projectRank = map[string]int{
	ProjectAdmin:        4,
	ProjectManager:      3,
	ProjectProductOwner: 3,
	ProjectMember:       1,
}

// Checker answers authorization questions against the database.
type Checker struct {
	db *gorm.DB
}

// NewChecker builds a checker.
func NewChecker(db *gorm.DB) *Checker { return &Checker{db: db} }

// WorkspaceRole returns the caller's role, or an error if not a member.
func (c *Checker) WorkspaceRole(ctx context.Context, workspaceID, userID string) (string, error) {
	var m model.WorkspaceMember
	err := c.db.WithContext(ctx).
		Where("workspace_id = ? AND user_id = ? AND status = 'active'", workspaceID, userID).
		Take(&m).Error
	if err == gorm.ErrRecordNotFound {
		return "", apperr.Forbidden("not_a_member", "You are not a member of this workspace")
	}
	if err != nil {
		return "", err
	}
	return m.Role, nil
}

// RequireWorkspaceRole asserts the caller has at least one of the given roles.
// Passing no roles only requires membership.
func (c *Checker) RequireWorkspaceRole(ctx context.Context, workspaceID, userID string, roles ...string) (string, error) {
	role, err := c.WorkspaceRole(ctx, workspaceID, userID)
	if err != nil {
		return "", err
	}
	if len(roles) == 0 {
		return role, nil
	}
	for _, r := range roles {
		if role == r {
			return role, nil
		}
	}
	// A higher-ranked role satisfies a lower-ranked requirement.
	for _, r := range roles {
		if workspaceRank[role] >= workspaceRank[r] {
			return role, nil
		}
	}
	return "", apperr.Forbidden("insufficient_role", "You do not have permission to perform this action")
}

// IsWorkspaceAdmin reports whether the user is owner or admin.
func (c *Checker) IsWorkspaceAdmin(ctx context.Context, workspaceID, userID string) bool {
	role, err := c.WorkspaceRole(ctx, workspaceID, userID)
	if err != nil {
		return false
	}
	return role == RoleOwner || role == RoleAdmin
}

// ProjectRole returns the caller's effective project role. Workspace admins/owners
// and the project lead implicitly hold the Project Admin role.
func (c *Checker) ProjectRole(ctx context.Context, projectID, userID string) (string, error) {
	var p model.Project
	if err := c.db.WithContext(ctx).Where("id = ? AND deleted_at IS NULL", projectID).Take(&p).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return "", apperr.NotFound("project_not_found", "Project not found")
		}
		return "", err
	}
	if role, err := c.WorkspaceRole(ctx, p.WorkspaceID, userID); err == nil {
		if role == RoleOwner || role == RoleAdmin {
			return ProjectAdmin, nil
		}
	}
	if p.LeadID != nil && *p.LeadID == userID {
		return ProjectAdmin, nil
	}
	var pm model.ProjectMember
	err := c.db.WithContext(ctx).
		Where("project_id = ? AND user_id = ?", projectID, userID).Take(&pm).Error
	if err == gorm.ErrRecordNotFound {
		// Being a workspace member grants the base project member role.
		if _, werr := c.WorkspaceRole(ctx, p.WorkspaceID, userID); werr != nil {
			return "", werr
		}
		return ProjectMember, nil
	}
	if err != nil {
		return "", err
	}
	return pm.Role, nil
}

// RequireProjectRole asserts the caller has at least one of the given project roles.
func (c *Checker) RequireProjectRole(ctx context.Context, projectID, userID string, roles ...string) error {
	role, err := c.ProjectRole(ctx, projectID, userID)
	if err != nil {
		return err
	}
	if len(roles) == 0 {
		return nil
	}
	for _, r := range roles {
		if role == r {
			return nil
		}
	}
	for _, r := range roles {
		if projectRank[role] >= projectRank[r] {
			return nil
		}
	}
	return apperr.Forbidden("insufficient_role", "You do not have permission to perform this action")
}
