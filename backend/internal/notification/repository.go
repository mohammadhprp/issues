package notification

import (
	"context"
	"errors"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/cursor"
	"gorm.io/datatypes"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository is the GORM persistence layer for notifications and preferences.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the notification repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// pageKey is the keyset position for notification pagination (created_at, id).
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

// Create inserts a notification.
func (r *Repository) Create(ctx context.Context, n *model.Notification) error {
	return r.db.WithContext(ctx).Create(n).Error
}

// List returns a user's notifications newest-first. When workspaceID is set only that
// workspace's notifications are returned. When unread is true only unread notifications
// are returned. It fetches limit+1 rows to detect a next page.
func (r *Repository) List(ctx context.Context, userID, workspaceID string, unread bool, limit int, after *pageKey) ([]model.Notification, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	q := r.db.WithContext(ctx).Model(&model.Notification{}).Where("user_id = ?", userID)
	if workspaceID != "" {
		q = q.Where("workspace_id = ?", workspaceID)
	}
	if unread {
		q = q.Where("read_at IS NULL")
	}
	if after != nil {
		q = q.Where("created_at < ? OR (created_at = ? AND id < ?)", after.CreatedAt, after.CreatedAt, after.ID)
	}
	var out []model.Notification
	err := q.Order("created_at DESC, id DESC").Limit(limit + 1).Find(&out).Error
	return out, err
}

// MarkRead marks one notification read for its owner.
func (r *Repository) MarkRead(ctx context.Context, userID, id string) error {
	res := r.db.WithContext(ctx).Model(&model.Notification{}).
		Where("id = ? AND user_id = ?", id, userID).
		Update("read_at", gorm.Expr("COALESCE(read_at, now())"))
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("notification_not_found", "Notification not found")
	}
	return nil
}

// MarkAllRead marks every unread notification read for a user.
func (r *Repository) MarkAllRead(ctx context.Context, userID string) (int64, error) {
	res := r.db.WithContext(ctx).Model(&model.Notification{}).
		Where("user_id = ? AND read_at IS NULL", userID).
		Update("read_at", gorm.Expr("now()"))
	return res.RowsAffected, res.Error
}

// Preferences returns every stored preference row for a user.
func (r *Repository) Preferences(ctx context.Context, userID string) ([]model.NotificationPreference, error) {
	var out []model.NotificationPreference
	err := r.db.WithContext(ctx).
		Where("user_id = ?", userID).Order("event_type").Find(&out).Error
	return out, err
}

// Preference returns a single stored preference, or (nil, nil) when unset.
func (r *Repository) Preference(ctx context.Context, userID, eventType string) (*model.NotificationPreference, error) {
	var p model.NotificationPreference
	err := r.db.WithContext(ctx).
		Where("user_id = ? AND event_type = ?", userID, eventType).Take(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// UpsertPreference inserts or updates a preference.
func (r *Repository) UpsertPreference(ctx context.Context, p *model.NotificationPreference) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "user_id"}, {Name: "event_type"}},
		DoUpdates: clause.AssignmentColumns([]string{"in_app", "email", "updated_at"}),
	}).Create(p).Error
}

// UsersByIDs batch-loads user profiles for actor/recipient display.
func (r *Repository) UsersByIDs(ctx context.Context, ids []string) (map[string]model.UserDTO, error) {
	out := map[string]model.UserDTO{}
	if len(ids) == 0 {
		return out, nil
	}
	var users []model.User
	if err := r.db.WithContext(ctx).Where("id IN ?", ids).Find(&users).Error; err != nil {
		return nil, err
	}
	for i := range users {
		out[users[i].ID] = users[i].DTO()
	}
	return out, nil
}

// UserByID loads a single user.
func (r *Repository) UserByID(ctx context.Context, id string) (*model.User, error) {
	var u model.User
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("user_not_found", "User not found")
	}
	return &u, err
}

// IssueByID loads an issue for notification context.
func (r *Repository) IssueByID(ctx context.Context, id string) (*model.Issue, error) {
	var i model.Issue
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&i).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("issue_not_found", "Issue not found")
	}
	return &i, err
}

// SMTPConfigRaw returns the stored smtp_config JSON for a workspace ({} if unset).
func (r *Repository) SMTPConfigRaw(ctx context.Context, workspaceID string) (datatypes.JSON, error) {
	var row model.WorkspaceSetting
	err := r.db.WithContext(ctx).Where("workspace_id = ?", workspaceID).Take(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return datatypes.JSON([]byte("{}")), nil
	}
	if err != nil {
		return nil, err
	}
	if len(row.SMTPConfig) == 0 {
		return datatypes.JSON([]byte("{}")), nil
	}
	return row.SMTPConfig, nil
}

// UpsertSMTPConfig writes the smtp_config JSON for a workspace.
func (r *Repository) UpsertSMTPConfig(ctx context.Context, workspaceID string, raw datatypes.JSON) error {
	return r.db.WithContext(ctx).Exec(`
		INSERT INTO workspace_settings (workspace_id, smtp_config, updated_at)
		VALUES (?, ?, now())
		ON CONFLICT (workspace_id)
		DO UPDATE SET smtp_config = EXCLUDED.smtp_config, updated_at = now()`,
		workspaceID, raw).Error
}

// CreateDelivery records a provider send attempt.
func (r *Repository) CreateDelivery(ctx context.Context, d *model.NotificationDelivery) error {
	return r.db.WithContext(ctx).Create(d).Error
}
