package workspace

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
)

// Repository is the GORM persistence layer for workspaces and members.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Create inserts a workspace.
func (r *Repository) Create(ctx context.Context, w *model.Workspace) error {
	return r.db.WithContext(ctx).Create(w).Error
}

// Get loads a workspace by id.
func (r *Repository) Get(ctx context.Context, id string) (*model.Workspace, error) {
	var w model.Workspace
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&w).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("workspace_not_found", "Workspace not found")
	}
	return &w, err
}

// GetBySlug loads a workspace by slug.
func (r *Repository) GetBySlug(ctx context.Context, slug string) (*model.Workspace, error) {
	var w model.Workspace
	err := r.db.WithContext(ctx).Where("slug = ?", slug).Take(&w).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("workspace_not_found", "Workspace not found")
	}
	return &w, err
}

// Delete removes a workspace. Every workspace-scoped table cascades from the
// workspaces row, so this deletes its projects, issues, wiki, teams and files rows.
func (r *Repository) Delete(ctx context.Context, id string) error {
	res := r.db.WithContext(ctx).Where("id = ?", id).Delete(&model.Workspace{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("workspace_not_found", "Workspace not found")
	}
	return nil
}

// FileObjectKeys lists the object-store keys of every file in a workspace.
func (r *Repository) FileObjectKeys(ctx context.Context, workspaceID string) ([]string, error) {
	var keys []string
	err := r.db.WithContext(ctx).Raw(
		`SELECT object_key FROM files WHERE workspace_id = ?`, workspaceID).Scan(&keys).Error
	return keys, err
}

// Update applies a partial update.
func (r *Repository) Update(ctx context.Context, id string, fields map[string]any) error {
	return r.db.WithContext(ctx).Model(&model.Workspace{}).Where("id = ?", id).Updates(fields).Error
}

// ListForUser lists workspaces the user belongs to.
func (r *Repository) ListForUser(ctx context.Context, userID string) ([]model.WorkspaceDTO, error) {
	var rows []model.WorkspaceWithRole
	err := r.db.WithContext(ctx).Raw(`
		SELECT w.id, w.name, w.slug, w.description, w.icon, w.owner_id,
		       w.created_at, w.updated_at, m.role
		  FROM workspace_members m
		  JOIN workspaces w ON w.id = m.workspace_id
		 WHERE m.user_id = ? AND m.status = 'active'
		 ORDER BY w.name`, userID).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]model.WorkspaceDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.DTO())
	}
	return out, nil
}

// SlugExists reports whether a slug is taken.
func (r *Repository) SlugExists(ctx context.Context, slug string) (bool, error) {
	var exists bool
	err := r.db.WithContext(ctx).Raw(
		`SELECT EXISTS(SELECT 1 FROM workspaces WHERE slug = ?)`, slug).Scan(&exists).Error
	return exists, err
}

// AddMember inserts a workspace membership.
func (r *Repository) AddMember(ctx context.Context, m *model.WorkspaceMember) error {
	return r.db.WithContext(ctx).Create(m).Error
}

// MemberRole returns the member row for a user.
func (r *Repository) MemberRole(ctx context.Context, workspaceID, userID string) (*model.WorkspaceMember, error) {
	var m model.WorkspaceMember
	err := r.db.WithContext(ctx).
		Where("workspace_id = ? AND user_id = ?", workspaceID, userID).Take(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("member_not_found", "Member not found")
	}
	return &m, err
}

// ListMembers lists workspace members with profiles.
func (r *Repository) ListMembers(ctx context.Context, workspaceID string) ([]model.MemberDTO, error) {
	var out []model.MemberDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT m.id, m.user_id, u.email, u.name, u.avatar_url, m.role, m.status, m.created_at
		  FROM workspace_members m
		  JOIN users u ON u.id = m.user_id
		 WHERE m.workspace_id = ?
		 ORDER BY u.name`, workspaceID).Scan(&out).Error
	return out, err
}

// UpdateMemberRole changes a member's role.
func (r *Repository) UpdateMemberRole(ctx context.Context, memberID, role string) error {
	res := r.db.WithContext(ctx).Model(&model.WorkspaceMember{}).
		Where("id = ?", memberID).Update("role", role)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("member_not_found", "Member not found")
	}
	return nil
}

// RemoveMember deletes a membership.
func (r *Repository) RemoveMember(ctx context.Context, memberID string) error {
	res := r.db.WithContext(ctx).Where("id = ?", memberID).Delete(&model.WorkspaceMember{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("member_not_found", "Member not found")
	}
	return nil
}

// UserByEmail finds a user by email (for direct invite of existing users).
func (r *Repository) UserByEmail(ctx context.Context, email string) (*model.User, error) {
	var u model.User
	err := r.db.WithContext(ctx).Where("lower(email) = ?", strings.ToLower(email)).Take(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("user_not_found", "No user with that email")
	}
	return &u, err
}

// UserIsSuperAdmin reports whether a user has platform super-admin access.
func (r *Repository) UserIsSuperAdmin(ctx context.Context, userID string) (bool, error) {
	var vals []bool
	err := r.db.WithContext(ctx).Model(&model.User{}).
		Where("id = ?", userID).Pluck("is_super_admin", &vals).Error
	if err != nil {
		return false, err
	}
	return len(vals) > 0 && vals[0], nil
}

// EnsureSettings creates the settings row if missing.
func (r *Repository) EnsureSettings(ctx context.Context, workspaceID string) error {
	s := &model.WorkspaceSetting{WorkspaceID: workspaceID}
	return r.db.WithContext(ctx).Where(model.WorkspaceSetting{WorkspaceID: workspaceID}).
		FirstOrCreate(s).Error
}

// CreateInvite inserts a pending invite.
func (r *Repository) CreateInvite(ctx context.Context, inv *model.WorkspaceInvite) error {
	return r.db.WithContext(ctx).Create(inv).Error
}

// AcceptInvite marks an invite accepted and adds the member.
func (r *Repository) AcceptInvite(ctx context.Context, tokenHash, userID string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var inv model.WorkspaceInvite
		if err := tx.Where("token_hash = ? AND accepted_at IS NULL AND expires_at > now()", tokenHash).
			Take(&inv).Error; err != nil {
			return apperr.Invalid("invalid_invite", "This invite is invalid or has expired")
		}
		if err := tx.Model(&model.WorkspaceInvite{}).Where("id = ?", inv.ID).
			Update("accepted_at", gorm.Expr("now()")).Error; err != nil {
			return err
		}
		m := &model.WorkspaceMember{ID: ids.New(), WorkspaceID: inv.WorkspaceID, UserID: userID, Role: inv.Role, Status: "active"}
		return tx.Create(m).Error
	})
}

// InviteDTO is the API representation of a pending workspace invitation.
type InviteDTO struct {
	ID          string    `json:"id"`
	WorkspaceID string    `json:"workspace_id"`
	Email       string    `json:"email"`
	Role        string    `json:"role"`
	InvitedBy   *string   `json:"invited_by"`
	ExpiresAt   time.Time `json:"expires_at"`
	CreatedAt   time.Time `json:"created_at"`
	Status      string    `json:"status"`
}

// ListInvites lists pending, unexpired invitations for a workspace.
func (r *Repository) ListInvites(ctx context.Context, workspaceID string) ([]InviteDTO, error) {
	var out []InviteDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT id, workspace_id, email, role, invited_by, expires_at, created_at
		  FROM workspace_invites
		 WHERE workspace_id = ? AND accepted_at IS NULL AND expires_at > now()
		 ORDER BY created_at DESC`, workspaceID).Scan(&out).Error
	if err != nil {
		return nil, err
	}
	for i := range out {
		out[i].Status = "pending"
	}
	return out, nil
}

// DeleteInvite removes a pending invitation scoped to its workspace.
func (r *Repository) DeleteInvite(ctx context.Context, workspaceID, inviteID string) error {
	res := r.db.WithContext(ctx).
		Where("id = ? AND workspace_id = ?", inviteID, workspaceID).
		Delete(&model.WorkspaceInvite{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("invite_not_found", "Invitation not found")
	}
	return nil
}

// NewInviteToken returns a token and hash for an invite.
func NewInviteToken() (string, string) { return crypto.RandomToken(24) }

// isDuplicate reports whether err is a unique-violation.
func isDuplicate(err error) bool { return db.IsUniqueViolation(err) }

// cryptoHash hashes a token for storage.
func cryptoHash(token string) string { return crypto.HashToken(token) }
