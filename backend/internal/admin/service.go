package admin

import (
	"context"

	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/settings"
)

// WorkspaceDeleter permanently removes a workspace and everything in it.
// Implemented by workspace.Service.
type WorkspaceDeleter interface {
	Delete(ctx context.Context, id string) error
}

// Service implements the super-admin console rules.
type Service struct {
	repo       *Repository
	settings   *settings.Service
	workspaces WorkspaceDeleter
}

// NewService builds the admin service.
func NewService(repo *Repository, st *settings.Service, workspaces WorkspaceDeleter) *Service {
	return &Service{repo: repo, settings: st, workspaces: workspaces}
}

// UserPatch is a partial user update; nil fields are left unchanged.
type UserPatch struct {
	IsActive     *bool `json:"is_active"`
	IsSuperAdmin *bool `json:"is_super_admin"`
}

func normalizeLimit(n int) int {
	if n <= 0 {
		return 25
	}
	if n > 100 {
		return 100
	}
	return n
}

// Stats returns the platform headline counts.
func (s *Service) Stats(ctx context.Context) (Stats, error) { return s.repo.Stats(ctx) }

// Settings returns the effective instance-wide settings.
func (s *Service) Settings(ctx context.Context) (settings.Values, error) {
	return s.settings.Get(ctx)
}

// UpdateSettings persists a partial settings change.
func (s *Service) UpdateSettings(ctx context.Context, actorID string, patch settings.Patch) (settings.Values, error) {
	return s.settings.Update(ctx, actorID, patch)
}

// SyncSuperAdmins grants super-admin access to every email in the list.
func (s *Service) SyncSuperAdmins(ctx context.Context, emails []string) (int64, error) {
	return s.repo.SyncSuperAdmins(ctx, emails)
}

// ListUsers returns a page of users and the cursor for the next page (if any).
func (s *Service) ListUsers(ctx context.Context, term string, limit int, raw string) ([]User, string, error) {
	limit = normalizeLimit(limit)
	after, err := decodeCursor(raw)
	if err != nil {
		return nil, "", err
	}
	rows, err := s.repo.ListUsers(ctx, term, limit, after)
	if err != nil {
		return nil, "", err
	}
	return trimUsers(rows, limit)
}

func trimUsers(rows []User, limit int) ([]User, string, error) {
	if len(rows) <= limit {
		return rows, "", nil
	}
	rows = rows[:limit]
	last := rows[len(rows)-1]
	return rows, encodeCursor(pageKey{CreatedAt: last.CreatedAt, ID: last.ID}), nil
}

// UpdateUser applies a guarded partial update to a user.
func (s *Service) UpdateUser(ctx context.Context, actorID, targetID string, patch UserPatch) (User, error) {
	current, err := s.repo.GetUser(ctx, targetID)
	if err != nil {
		return User{}, err
	}
	active := patch.IsActive != nil && !*patch.IsActive
	demote := patch.IsSuperAdmin != nil && !*patch.IsSuperAdmin

	// A super admin may not lock themselves out of the console.
	if targetID == actorID && (active || demote) {
		return User{}, apperr.Conflict("cannot_modify_self", "You cannot deactivate or demote your own account")
	}
	// The platform must always keep at least one active super admin.
	if current.IsSuperAdmin && current.IsActive && (demote || active) {
		n, err := s.repo.CountActiveSuperAdmins(ctx)
		if err != nil {
			return User{}, err
		}
		if n <= 1 {
			return User{}, apperr.Conflict("last_super_admin", "At least one active super admin is required")
		}
	}

	fields := map[string]any{}
	if patch.IsActive != nil {
		fields["is_active"] = *patch.IsActive
	}
	if patch.IsSuperAdmin != nil {
		fields["is_super_admin"] = *patch.IsSuperAdmin
	}
	if len(fields) > 0 {
		if err := s.repo.UpdateUser(ctx, targetID, fields); err != nil {
			return User{}, err
		}
	}
	// Deactivating an account immediately ends its sessions.
	if active {
		if err := s.repo.RevokeSessions(ctx, targetID); err != nil {
			return User{}, err
		}
	}
	return s.repo.GetUser(ctx, targetID)
}

// ListWorkspaces returns a page of workspaces and the next-page cursor.
func (s *Service) ListWorkspaces(ctx context.Context, term string, limit int, raw string) ([]Workspace, string, error) {
	limit = normalizeLimit(limit)
	after, err := decodeCursor(raw)
	if err != nil {
		return nil, "", err
	}
	rows, err := s.repo.ListWorkspaces(ctx, term, limit, after)
	if err != nil {
		return nil, "", err
	}
	if len(rows) <= limit {
		return rows, "", nil
	}
	rows = rows[:limit]
	last := rows[len(rows)-1]
	return rows, encodeCursor(pageKey{CreatedAt: last.CreatedAt, ID: last.ID}), nil
}

// GetWorkspace loads a workspace with its members.
func (s *Service) GetWorkspace(ctx context.Context, id string) (*WorkspaceDetail, error) {
	return s.repo.Detail(ctx, id)
}

// DeleteWorkspace permanently removes a workspace and all of its data.
func (s *Service) DeleteWorkspace(ctx context.Context, id string) error {
	if _, err := s.repo.GetWorkspace(ctx, id); err != nil {
		return err
	}
	return s.workspaces.Delete(ctx, id)
}

// RemoveMember removes a user from a workspace, guarding the last owner.
func (s *Service) RemoveMember(ctx context.Context, workspaceID, userID string) error {
	m, err := s.repo.FindMemberByUser(ctx, workspaceID, userID)
	if err != nil {
		return err
	}
	if m.Role == "owner" {
		n, err := s.repo.CountOwners(ctx, workspaceID)
		if err != nil {
			return err
		}
		if n <= 1 {
			return apperr.Conflict("last_owner", "A workspace must have at least one owner")
		}
	}
	return s.repo.DeleteMember(ctx, m.ID, workspaceID)
}
