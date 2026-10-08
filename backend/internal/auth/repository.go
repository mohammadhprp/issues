package auth

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
)

// ErrNotFound is returned when a record does not exist.
var ErrNotFound = errors.New("not found")

// Repository is the GORM-backed persistence layer for auth.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds a repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// CreateUser inserts a user.
func (r *Repository) CreateUser(ctx context.Context, u *model.User) error {
	return r.db.WithContext(ctx).Create(u).Error
}

// UserByEmail performs a case-insensitive email lookup.
func (r *Repository) UserByEmail(ctx context.Context, email string) (*model.User, error) {
	var u model.User
	err := r.db.WithContext(ctx).Where("lower(email) = ?", strings.ToLower(strings.TrimSpace(email))).Take(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &u, err
}

// UserByID loads a user by primary key.
func (r *Repository) UserByID(ctx context.Context, id string) (*model.User, error) {
	var u model.User
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &u, err
}

// UpdatePassword sets a new password hash.
func (r *Repository) UpdatePassword(ctx context.Context, userID, hash string) error {
	return r.db.WithContext(ctx).Model(&model.User{}).
		Where("id = ?", userID).Update("password_hash", hash).Error
}

// CreateSession inserts a session row.
func (r *Repository) CreateSession(ctx context.Context, s *model.Session) error {
	return r.db.WithContext(ctx).Create(s).Error
}

// SessionByTokenHash loads a session by token hash.
func (r *Repository) SessionByTokenHash(ctx context.Context, hash string) (*model.Session, error) {
	var s model.Session
	err := r.db.WithContext(ctx).Where("token_hash = ?", hash).Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &s, err
}

// SessionByID loads a session by primary key.
func (r *Repository) SessionByID(ctx context.Context, id string) (*model.Session, error) {
	var s model.Session
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &s, err
}

// DeleteSessionByID removes a session by primary key (logout / revocation).
func (r *Repository) DeleteSessionByID(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", id).Delete(&model.Session{}).Error
}

// TouchSession updates last-seen time.
func (r *Repository) TouchSession(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Model(&model.Session{}).
		Where("id = ?", id).Update("last_seen_at", time.Now().UTC()).Error
}

// DeleteSession removes a session by token hash.
func (r *Repository) DeleteSession(ctx context.Context, hash string) error {
	return r.db.WithContext(ctx).Where("token_hash = ?", hash).Delete(&model.Session{}).Error
}

// DeleteExpiredSessions prunes expired sessions.
func (r *Repository) DeleteExpiredSessions(ctx context.Context) error {
	return r.db.WithContext(ctx).Where("expires_at < now()").Delete(&model.Session{}).Error
}

// CreatePasswordReset inserts a password reset token.
func (r *Repository) CreatePasswordReset(ctx context.Context, p *model.PasswordReset) error {
	return r.db.WithContext(ctx).Create(p).Error
}

// PasswordResetByHash loads an unused reset token.
func (r *Repository) PasswordResetByHash(ctx context.Context, hash string) (*model.PasswordReset, error) {
	var p model.PasswordReset
	err := r.db.WithContext(ctx).
		Where("token_hash = ? AND used_at IS NULL AND expires_at > now()", hash).Take(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &p, err
}

// ConsumePasswordReset atomically marks a reset token used and updates the password.
func (r *Repository) ConsumePasswordReset(ctx context.Context, resetID, userID, hash string) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		res := tx.Model(&model.PasswordReset{}).
			Where("id = ? AND used_at IS NULL", resetID).
			Update("used_at", time.Now().UTC())
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrNotFound
		}
		if err := tx.Model(&model.User{}).Where("id = ?", userID).
			Update("password_hash", hash).Error; err != nil {
			return err
		}
		// Invalidate all existing sessions for safety.
		return tx.Where("user_id = ?", userID).Delete(&model.Session{}).Error
	})
}

// WorkspacesForUser lists active workspace memberships for a user.
func (r *Repository) WorkspacesForUser(ctx context.Context, userID string) ([]model.WorkspaceWithRole, error) {
	var out []model.WorkspaceWithRole
	err := r.db.WithContext(ctx).Raw(`
		SELECT w.id, w.name, w.slug, w.description, w.icon, w.owner_id,
		       w.created_at, w.updated_at, m.role
		  FROM workspace_members m
		  JOIN workspaces w ON w.id = m.workspace_id
		 WHERE m.user_id = ? AND m.status = 'active'
		 ORDER BY w.name`, userID).Scan(&out).Error
	return out, err
}

// PendingInvite is a workspace invitation addressed to an email address.
type PendingInvite struct {
	ID            string    `json:"id"`
	WorkspaceID   string    `json:"workspace_id"`
	WorkspaceName string    `json:"workspace_name"`
	WorkspaceSlug string    `json:"workspace_slug"`
	WorkspaceIcon *string   `json:"workspace_icon"`
	Role          string    `json:"role"`
	CreatedAt     time.Time `json:"created_at"`
}

// PendingInvitesForEmail lists unexpired, unaccepted invitations for an email.
func (r *Repository) PendingInvitesForEmail(ctx context.Context, email string) ([]PendingInvite, error) {
	var out []PendingInvite
	err := r.db.WithContext(ctx).Raw(`
		SELECT i.id, i.workspace_id, w.name AS workspace_name, w.slug AS workspace_slug,
		       w.icon AS workspace_icon, i.role, i.created_at
		  FROM workspace_invites i
		  JOIN workspaces w ON w.id = i.workspace_id
		 WHERE lower(i.email) = ? AND i.accepted_at IS NULL AND i.expires_at > now()
		 ORDER BY i.created_at DESC`, strings.ToLower(strings.TrimSpace(email))).Scan(&out).Error
	return out, err
}

// AcceptPendingInvites adds the user to every workspace they were invited to and
// marks those invitations accepted. It is idempotent (existing memberships are
// left untouched) and is called on register/login so an invited person lands in
// the workspace immediately.
func (r *Repository) AcceptPendingInvites(ctx context.Context, userID, email string) (int, error) {
	accepted := 0
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var invites []model.WorkspaceInvite
		if err := tx.Where("lower(email) = ? AND accepted_at IS NULL AND expires_at > now()",
			strings.ToLower(strings.TrimSpace(email))).Find(&invites).Error; err != nil {
			return err
		}
		for _, inv := range invites {
			var exists int64
			if err := tx.Model(&model.WorkspaceMember{}).
				Where("workspace_id = ? AND user_id = ?", inv.WorkspaceID, userID).
				Count(&exists).Error; err != nil {
				return err
			}
			if exists == 0 {
				m := &model.WorkspaceMember{
					ID: ids.New(), WorkspaceID: inv.WorkspaceID, UserID: userID,
					Role: inv.Role, Status: "active",
				}
				if err := tx.Create(m).Error; err != nil {
					return err
				}
			}
			if err := tx.Model(&model.WorkspaceInvite{}).Where("id = ?", inv.ID).
				Update("accepted_at", time.Now().UTC()).Error; err != nil {
				return err
			}
			accepted++
		}
		return nil
	})
	return accepted, err
}
