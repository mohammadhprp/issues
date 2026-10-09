package admin

import (
	"context"
	"errors"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/cursor"
	"gorm.io/gorm"
)

// Stats are the headline counts shown on the admin overview.
type Stats struct {
	Users       int64 `json:"users"`
	ActiveUsers int64 `json:"active_users"`
	SuperAdmins int64 `json:"super_admins"`
	Workspaces  int64 `json:"workspaces"`
}

// User is a user row in the admin console.
type User struct {
	ID             string    `json:"id"`
	Email          string    `json:"email"`
	Name           string    `json:"name"`
	IsActive       bool      `json:"is_active"`
	IsSuperAdmin   bool      `json:"is_super_admin"`
	WorkspaceCount int64     `json:"workspace_count"`
	CreatedAt      time.Time `json:"created_at"`
}

// WorkspaceOwner is the owner summary embedded in a workspace row.
type WorkspaceOwner struct {
	ID    string `json:"id"`
	Email string `json:"email"`
	Name  string `json:"name"`
}

// Workspace is a workspace row in the admin console.
type Workspace struct {
	ID          string          `json:"id"`
	Name        string          `json:"name"`
	Slug        string          `json:"slug"`
	Icon        *string         `json:"icon"`
	Owner       *WorkspaceOwner `json:"owner"`
	MemberCount int64           `json:"member_count"`
	CreatedAt   time.Time       `json:"created_at"`
}

// Member is a workspace member row.
type Member struct {
	ID        string    `json:"id"`
	UserID    string    `json:"user_id"`
	Email     string    `json:"email"`
	Name      string    `json:"name"`
	Role      string    `json:"role"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"created_at"`
}

// WorkspaceDetail is the admin view of a single workspace and its members.
type WorkspaceDetail struct {
	ID          string          `json:"id"`
	Name        string          `json:"name"`
	Slug        string          `json:"slug"`
	Description *string         `json:"description"`
	Icon        *string         `json:"icon"`
	Owner       *WorkspaceOwner `json:"owner"`
	CreatedAt   time.Time       `json:"created_at"`
	UpdatedAt   time.Time       `json:"updated_at"`
	Members     []Member        `json:"members"`
}

// pageKey is a keyset pagination position (created_at, id), newest-first.
type pageKey struct {
	CreatedAt time.Time
	ID        string
}

func encodeCursor(k pageKey) string {
	return cursor.Encode(k.CreatedAt.UTC().Format(time.RFC3339Nano), k.ID)
}

func decodeCursor(raw string) (*pageKey, error) {
	if raw == "" {
		return nil, nil
	}
	parts, err := cursor.Decode(raw)
	if err != nil || len(parts) < 2 {
		return nil, apperr.Invalid("invalid_cursor", "Invalid pagination cursor")
	}
	ts, err := time.Parse(time.RFC3339Nano, parts[0])
	if err != nil {
		return nil, apperr.Invalid("invalid_cursor", "Invalid pagination cursor")
	}
	return &pageKey{CreatedAt: ts, ID: parts[1]}, nil
}

// Repository is the GORM persistence layer for the admin console.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the admin repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Stats returns the platform headline counts.
func (r *Repository) Stats(ctx context.Context) (Stats, error) {
	var s Stats
	g := r.db.WithContext(ctx)
	if err := g.Model(&model.User{}).Count(&s.Users).Error; err != nil {
		return s, err
	}
	if err := g.Model(&model.User{}).Where("is_active").Count(&s.ActiveUsers).Error; err != nil {
		return s, err
	}
	if err := g.Model(&model.User{}).Where("is_super_admin").Count(&s.SuperAdmins).Error; err != nil {
		return s, err
	}
	if err := g.Model(&model.Workspace{}).Count(&s.Workspaces).Error; err != nil {
		return s, err
	}
	return s, nil
}

// ListUsers returns a page of users (newest first) matching an optional search term.
func (r *Repository) ListUsers(ctx context.Context, term string, limit int, after *pageKey) ([]User, error) {
	q := r.db.WithContext(ctx).Table("users AS u").
		Select(`u.id, u.email, u.name, u.is_active, u.is_super_admin, u.created_at,
		        COALESCE(m.cnt, 0) AS workspace_count`).
		Joins(`LEFT JOIN (
		          SELECT user_id, COUNT(*) AS cnt FROM workspace_members
		          WHERE status = 'active' GROUP BY user_id
		        ) m ON m.user_id = u.id`)
	if term != "" {
		like := "%" + term + "%"
		q = q.Where("(u.email ILIKE ? OR u.name ILIKE ?)", like, like)
	}
	if after != nil {
		q = q.Where("u.created_at < ? OR (u.created_at = ? AND u.id < ?)", after.CreatedAt, after.CreatedAt, after.ID)
	}
	out := make([]User, 0)
	err := q.Order("u.created_at DESC, u.id DESC").Limit(limit + 1).Scan(&out).Error
	return out, err
}

// GetUser loads one user row by id.
func (r *Repository) GetUser(ctx context.Context, id string) (User, error) {
	var out User
	err := r.db.WithContext(ctx).Table("users AS u").
		Select(`u.id, u.email, u.name, u.is_active, u.is_super_admin, u.created_at,
		        COALESCE(m.cnt, 0) AS workspace_count`).
		Joins(`LEFT JOIN (
		          SELECT user_id, COUNT(*) AS cnt FROM workspace_members
		          WHERE status = 'active' GROUP BY user_id
		        ) m ON m.user_id = u.id`).
		Where("u.id = ?", id).Take(&out).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return out, apperr.NotFound("user_not_found", "User not found")
	}
	return out, err
}

// UpdateUser applies a partial update to a user.
func (r *Repository) UpdateUser(ctx context.Context, id string, fields map[string]any) error {
	return r.db.WithContext(ctx).Model(&model.User{}).Where("id = ?", id).Updates(fields).Error
}

// RevokeSessions deletes every session belonging to a user.
func (r *Repository) RevokeSessions(ctx context.Context, userID string) error {
	return r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&model.Session{}).Error
}

// CountActiveSuperAdmins counts super admins whose account is active.
func (r *Repository) CountActiveSuperAdmins(ctx context.Context) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&model.User{}).
		Where("is_super_admin AND is_active").Count(&n).Error
	return n, err
}

// SyncSuperAdmins grants super-admin access to every user whose email is listed.
// It never demotes users removed from the list.
func (r *Repository) SyncSuperAdmins(ctx context.Context, emails []string) (int64, error) {
	if len(emails) == 0 {
		return 0, nil
	}
	res := r.db.WithContext(ctx).Model(&model.User{}).
		Where("is_super_admin = false").
		Where("lower(email) IN ?", emails).
		Update("is_super_admin", true)
	return res.RowsAffected, res.Error
}

// workspaceRow is the flat scan target for a workspace list row.
type workspaceRow struct {
	ID          string
	Name        string
	Slug        string
	Icon        *string
	CreatedAt   time.Time
	MemberCount int64
	OwnerID     *string
	OwnerEmail  *string
	OwnerName   *string
}

// ListWorkspaces returns a page of workspaces (newest first) matching an optional term.
func (r *Repository) ListWorkspaces(ctx context.Context, term string, limit int, after *pageKey) ([]Workspace, error) {
	q := r.db.WithContext(ctx).Table("workspaces AS w").
		Select(`w.id, w.name, w.slug, w.icon, w.created_at,
		        COALESCE(mc.cnt, 0) AS member_count,
		        o.id AS owner_id, o.email AS owner_email, o.name AS owner_name`).
		Joins("LEFT JOIN users o ON o.id = w.owner_id").
		Joins(`LEFT JOIN (
		          SELECT workspace_id, COUNT(*) AS cnt FROM workspace_members
		          WHERE status = 'active' GROUP BY workspace_id
		        ) mc ON mc.workspace_id = w.id`)
	if term != "" {
		like := "%" + term + "%"
		q = q.Where("(w.name ILIKE ? OR w.slug ILIKE ?)", like, like)
	}
	if after != nil {
		q = q.Where("w.created_at < ? OR (w.created_at = ? AND w.id < ?)", after.CreatedAt, after.CreatedAt, after.ID)
	}
	var rows []workspaceRow
	if err := q.Order("w.created_at DESC, w.id DESC").Limit(limit + 1).Scan(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]Workspace, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.toDTO())
	}
	return out, nil
}

func (row workspaceRow) toDTO() Workspace {
	w := Workspace{
		ID: row.ID, Name: row.Name, Slug: row.Slug, Icon: row.Icon,
		MemberCount: row.MemberCount, CreatedAt: row.CreatedAt,
	}
	if row.OwnerID != nil {
		w.Owner = &WorkspaceOwner{ID: *row.OwnerID, Email: deref(row.OwnerEmail), Name: deref(row.OwnerName)}
	}
	return w
}

// GetWorkspace loads a workspace row by id.
func (r *Repository) GetWorkspace(ctx context.Context, id string) (Workspace, error) {
	var rows []workspaceRow
	err := r.db.WithContext(ctx).Table("workspaces AS w").
		Select(`w.id, w.name, w.slug, w.icon, w.created_at,
		        COALESCE(mc.cnt, 0) AS member_count,
		        o.id AS owner_id, o.email AS owner_email, o.name AS owner_name`).
		Joins("LEFT JOIN users o ON o.id = w.owner_id").
		Joins(`LEFT JOIN (
		          SELECT workspace_id, COUNT(*) AS cnt FROM workspace_members
		          WHERE status = 'active' GROUP BY workspace_id
		        ) mc ON mc.workspace_id = w.id`).
		Where("w.id = ?", id).Limit(1).Scan(&rows).Error
	if err != nil {
		return Workspace{}, err
	}
	if len(rows) == 0 {
		return Workspace{}, apperr.NotFound("workspace_not_found", "Workspace not found")
	}
	return rows[0].toDTO(), nil
}

// Detail loads a workspace with its members for the admin detail view.
func (r *Repository) Detail(ctx context.Context, id string) (*WorkspaceDetail, error) {
	var w model.Workspace
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&w).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("workspace_not_found", "Workspace not found")
	}
	if err != nil {
		return nil, err
	}
	detail := &WorkspaceDetail{
		ID: w.ID, Name: w.Name, Slug: w.Slug, Description: w.Description, Icon: w.Icon,
		CreatedAt: w.CreatedAt, UpdatedAt: w.UpdatedAt,
	}
	var owner model.User
	if err := r.db.WithContext(ctx).Where("id = ?", w.OwnerID).Take(&owner).Error; err == nil {
		detail.Owner = &WorkspaceOwner{ID: owner.ID, Email: owner.Email, Name: owner.Name}
	}
	var members []Member
	err = r.db.WithContext(ctx).Table("workspace_members AS m").
		Select("m.id, m.user_id, u.email, u.name, m.role, m.status, m.created_at").
		Joins("JOIN users u ON u.id = m.user_id").
		Where("m.workspace_id = ?", id).
		Order("m.created_at ASC").Scan(&members).Error
	if err != nil {
		return nil, err
	}
	if members == nil {
		members = []Member{}
	}
	detail.Members = members
	return detail, nil
}

// FindMemberByUser loads a membership by workspace and user id.
func (r *Repository) FindMemberByUser(ctx context.Context, workspaceID, userID string) (*model.WorkspaceMember, error) {
	var m model.WorkspaceMember
	err := r.db.WithContext(ctx).
		Where("workspace_id = ? AND user_id = ?", workspaceID, userID).Take(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("member_not_found", "Member not found")
	}
	return &m, err
}

// CountOwners counts workspace owners.
func (r *Repository) CountOwners(ctx context.Context, workspaceID string) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&model.WorkspaceMember{}).
		Where("workspace_id = ? AND role = 'owner'", workspaceID).Count(&n).Error
	return n, err
}

// DeleteMember removes a membership row by its id.
func (r *Repository) DeleteMember(ctx context.Context, memberID, workspaceID string) error {
	return r.db.WithContext(ctx).
		Where("id = ? AND workspace_id = ?", memberID, workspaceID).
		Delete(&model.WorkspaceMember{}).Error
}

func deref(v *string) string {
	if v == nil {
		return ""
	}
	return *v
}
