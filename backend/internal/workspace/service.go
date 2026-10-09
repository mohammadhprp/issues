package workspace

import (
	"context"
	"regexp"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"github.com/mohammadhprp/issues/internal/platform/log"
	"github.com/mohammadhprp/issues/internal/settings"
	"gorm.io/gorm"
)

// ObjectDeleter removes stored file objects (implemented by storage.S3).
type ObjectDeleter interface {
	DeleteObject(ctx context.Context, key string) error
}

// Service implements workspace business rules.
type Service struct {
	repo     *Repository
	db       *gorm.DB
	cfg      *config.Config
	outbox   *outbox.Enqueuer
	settings *settings.Service
	objects  ObjectDeleter
}

// NewService builds the workspace service.
func NewService(repo *Repository, db *gorm.DB, cfg *config.Config, enq *outbox.Enqueuer, st *settings.Service, objects ObjectDeleter) *Service {
	return &Service{repo: repo, db: db, cfg: cfg, outbox: enq, settings: st, objects: objects}
}

// Delete permanently removes a workspace and everything in it. Database rows
// cascade from the workspace; stored file objects are removed afterwards on a
// best-effort basis, since a failed object delete must not resurrect the workspace.
func (s *Service) Delete(ctx context.Context, workspaceID string) error {
	keys, err := s.repo.FileObjectKeys(ctx, workspaceID)
	if err != nil {
		return err
	}
	if err := s.repo.Delete(ctx, workspaceID); err != nil {
		return err
	}
	for _, key := range keys {
		if err := s.objects.DeleteObject(ctx, key); err != nil {
			log.Warn("workspace delete: could not remove stored file", "workspace_id", workspaceID, "key", key, "error", err)
		}
	}
	return nil
}

// List returns the caller's workspaces.
func (s *Service) List(ctx context.Context, userID string) ([]model.WorkspaceDTO, error) {
	return s.repo.ListForUser(ctx, userID)
}

// Create creates a workspace with the caller as owner and initializes settings.
func (s *Service) Create(ctx context.Context, userID, name, description, slug string) (*model.WorkspaceDTO, error) {
	if err := s.authorizeCreate(ctx, userID); err != nil {
		return nil, err
	}
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, apperr.Invalid("invalid_name", "Workspace name is required")
	}
	if slug == "" {
		slug = slugify(name)
	}
	var err error
	slug, err = s.uniqueSlug(ctx, slug)
	if err != nil {
		return nil, err
	}
	w := &model.Workspace{
		ID:      ids.New(),
		Name:    name,
		Slug:    slug,
		OwnerID: userID,
	}
	if description != "" {
		w.Description = &description
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(w).Error; err != nil {
			return err
		}
		owner := &model.WorkspaceMember{
			ID: ids.New(), WorkspaceID: w.ID, UserID: userID, Role: "owner", Status: "active",
		}
		if err := tx.Create(owner).Error; err != nil {
			return err
		}
		return tx.Where(model.WorkspaceSetting{WorkspaceID: w.ID}).
			FirstOrCreate(&model.WorkspaceSetting{WorkspaceID: w.ID}).Error
	})
	if err != nil {
		return nil, err
	}
	dto := model.WorkspaceDTO{
		ID: w.ID, Name: w.Name, Slug: w.Slug, Description: w.Description,
		Icon: w.Icon, OwnerID: w.OwnerID, Role: "owner",
		CreatedAt: w.CreatedAt, UpdatedAt: w.UpdatedAt,
	}
	return &dto, nil
}

// Get loads a workspace by id.
func (s *Service) Get(ctx context.Context, id string) (*model.Workspace, error) {
	return s.repo.Get(ctx, id)
}

// authorizeCreate enforces the instance-wide workspace creation switch. Super
// admins may always create workspaces; everyone else needs the setting enabled.
func (s *Service) authorizeCreate(ctx context.Context, userID string) error {
	isSuper, err := s.repo.UserIsSuperAdmin(ctx, userID)
	if err != nil {
		return err
	}
	if isSuper {
		return nil
	}
	vals, err := s.settings.Get(ctx)
	if err != nil {
		return err
	}
	if !vals.WorkspaceCreationEnabled {
		return apperr.Forbidden("workspace_creation_disabled", "Workspace creation is disabled on this instance")
	}
	return nil
}

// Update applies a partial update to a workspace.
func (s *Service) Update(ctx context.Context, id string, fields map[string]any) error {
	if len(fields) == 0 {
		return nil
	}
	return s.repo.Update(ctx, id, fields)
}

// ListMembers lists workspace members.
func (s *Service) ListMembers(ctx context.Context, workspaceID string) ([]model.MemberDTO, error) {
	return s.repo.ListMembers(ctx, workspaceID)
}

// InviteResult describes the outcome of an invite.
type InviteResult struct {
	Status  string           `json:"status"` // "added" | "invited"
	Member  *model.MemberDTO `json:"member,omitempty"`
	Message string           `json:"message,omitempty"`
}

// Invite adds an existing user directly or emails an invite link.
func (s *Service) Invite(ctx context.Context, workspaceID, actorID, email, role string) (*InviteResult, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return nil, apperr.Invalid("invalid_email", "Email is required")
	}
	if role == "" {
		role = "member"
	}
	if role != "admin" && role != "member" {
		return nil, apperr.Invalid("invalid_role", "Role must be admin or member")
	}

	if u, err := s.repo.UserByEmail(ctx, email); err == nil {
		m := &model.WorkspaceMember{
			ID: ids.New(), WorkspaceID: workspaceID, UserID: u.ID, Role: role, Status: "active",
		}
		if err := s.repo.AddMember(ctx, m); err != nil {
			if isDuplicate(err) {
				return nil, apperr.Conflict("already_member", "This user is already a member")
			}
			return nil, err
		}
		return &InviteResult{Status: "added", Member: &model.MemberDTO{
			ID: m.ID, UserID: u.ID, Email: u.Email, Name: u.Name, AvatarURL: u.AvatarURL,
			Role: role, Status: "active", CreatedAt: m.CreatedAt,
		}}, nil
	}

	token, hash := NewInviteToken()
	inv := &model.WorkspaceInvite{
		ID: ids.New(), WorkspaceID: workspaceID, Email: email, Role: role,
		TokenHash: hash, InvitedBy: &actorID, ExpiresAt: time.Now().UTC().Add(7 * 24 * time.Hour),
	}
	if err := s.repo.CreateInvite(ctx, inv); err != nil {
		return nil, err
	}
	link := strings.TrimRight(s.cfg.AppURL, "/") + "/invite?token=" + token
	_ = s.outbox.Enqueue(ctx, s.db, outbox.Event{
		AggregateType: "workspace_invite",
		AggregateID:   &inv.ID,
		EventType:     outbox.EventEmailRequested,
		Payload: map[string]any{
			"to":       email,
			"template": "workspace_invite",
			"vars":     map[string]any{"link": link, "role": role},
		},
	})
	return &InviteResult{Status: "invited", Message: "Invitation email sent"}, nil
}

// ListInvites lists pending invitations for a workspace.
func (s *Service) ListInvites(ctx context.Context, workspaceID string) ([]InviteDTO, error) {
	return s.repo.ListInvites(ctx, workspaceID)
}

// RevokeInvite deletes a pending invitation.
func (s *Service) RevokeInvite(ctx context.Context, workspaceID, inviteID string) error {
	return s.repo.DeleteInvite(ctx, workspaceID, inviteID)
}

// AcceptInvite adds the authenticated user to the inviting workspace.
func (s *Service) AcceptInvite(ctx context.Context, token, userID string) error {
	return s.repo.AcceptInvite(ctx, cryptoHash(token), userID)
}

// UpdateMemberRole changes a member's role.
func (s *Service) UpdateMemberRole(ctx context.Context, workspaceID, memberID, role string) error {
	if role != "owner" && role != "admin" && role != "member" {
		return apperr.Invalid("invalid_role", "Role must be owner, admin or member")
	}
	// Prevent removing the last owner.
	if role != "owner" {
		var m model.WorkspaceMember
		if err := s.db.WithContext(ctx).Where("id = ? AND workspace_id = ?", memberID, workspaceID).Take(&m).Error; err == nil && m.Role == "owner" {
			var owners int64
			s.db.WithContext(ctx).Model(&model.WorkspaceMember{}).
				Where("workspace_id = ? AND role = 'owner'", workspaceID).Count(&owners)
			if owners <= 1 {
				return apperr.Conflict("last_owner", "A workspace must have at least one owner")
			}
		}
	}
	return s.repo.UpdateMemberRole(ctx, memberID, role)
}

// RemoveMember deletes a membership, guarding the last owner.
func (s *Service) RemoveMember(ctx context.Context, workspaceID, memberID string) error {
	var m model.WorkspaceMember
	if err := s.db.WithContext(ctx).
		Where("id = ? AND workspace_id = ?", memberID, workspaceID).Take(&m).Error; err != nil {
		return apperr.NotFound("member_not_found", "Member not found")
	}
	if m.Role == "owner" {
		var owners int64
		s.db.WithContext(ctx).Model(&model.WorkspaceMember{}).
			Where("workspace_id = ? AND role = 'owner'", workspaceID).Count(&owners)
		if owners <= 1 {
			return apperr.Conflict("last_owner", "A workspace must have at least one owner")
		}
	}
	return s.repo.RemoveMember(ctx, memberID)
}

var nonSlug = regexp.MustCompile(`[^a-z0-9]+`)

func slugify(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = nonSlug.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	if s == "" {
		s = "workspace"
	}
	if len(s) > 40 {
		s = s[:40]
	}
	return s
}

func (s *Service) uniqueSlug(ctx context.Context, base string) (string, error) {
	candidate := base
	for i := 1; i < 50; i++ {
		exists, err := s.repo.SlugExists(ctx, candidate)
		if err != nil {
			return "", err
		}
		if !exists {
			return candidate, nil
		}
		candidate = base + "-" + itoa(i)
	}
	return base + "-" + ids.New()[:6], nil
}

func itoa(i int) string {
	if i == 0 {
		return "0"
	}
	var b [8]byte
	pos := len(b)
	for i > 0 {
		pos--
		b[pos] = byte('0' + i%10)
		i /= 10
	}
	return string(b[pos:])
}
