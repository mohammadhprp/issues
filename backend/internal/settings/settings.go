// Package settings stores instance-wide, super-admin-editable platform settings.
//
// Values written from the admin console live in the platform_settings table. Until
// a key has a row, its value comes from the environment defaults in config.Config;
// once an administrator saves a value the stored row wins.
package settings

import (
	"context"
	"encoding/json"

	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/model"
	"gorm.io/gorm"
)

// Setting keys stored in platform_settings.
const (
	KeyRegistrationEnabled      = "registration_enabled"
	KeyWorkspaceCreationEnabled = "workspace_creation_enabled"
)

// Values are the effective instance-wide switches.
type Values struct {
	RegistrationEnabled      bool `json:"registration_enabled"`
	WorkspaceCreationEnabled bool `json:"workspace_creation_enabled"`
}

// Patch is a partial settings update; nil fields are left unchanged.
type Patch struct {
	RegistrationEnabled      *bool `json:"registration_enabled"`
	WorkspaceCreationEnabled *bool `json:"workspace_creation_enabled"`
}

// Service reads and writes platform settings.
type Service struct {
	db       *gorm.DB
	defaults Values
}

// New builds the settings service from its environment defaults.
func New(db *gorm.DB, cfg *config.Config) *Service {
	return &Service{db: db, defaults: Values{
		RegistrationEnabled:      cfg.AllowRegistration,
		WorkspaceCreationEnabled: cfg.AllowWorkspaceCreation,
	}}
}

// Get returns the effective settings. Database rows override environment defaults.
func (s *Service) Get(ctx context.Context) (Values, error) {
	out := s.defaults
	var rows []model.PlatformSetting
	if err := s.db.WithContext(ctx).
		Where("key IN ?", []string{KeyRegistrationEnabled, KeyWorkspaceCreationEnabled}).
		Find(&rows).Error; err != nil {
		return out, err
	}
	for _, row := range rows {
		switch row.Key {
		case KeyRegistrationEnabled:
			_ = json.Unmarshal(row.Value, &out.RegistrationEnabled)
		case KeyWorkspaceCreationEnabled:
			_ = json.Unmarshal(row.Value, &out.WorkspaceCreationEnabled)
		}
	}
	return out, nil
}

// Update persists a partial change and returns the new effective settings.
func (s *Service) Update(ctx context.Context, actorID string, patch Patch) (Values, error) {
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if patch.RegistrationEnabled != nil {
			if err := putBool(tx, KeyRegistrationEnabled, *patch.RegistrationEnabled, actorID); err != nil {
				return err
			}
		}
		if patch.WorkspaceCreationEnabled != nil {
			if err := putBool(tx, KeyWorkspaceCreationEnabled, *patch.WorkspaceCreationEnabled, actorID); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return Values{}, err
	}
	return s.Get(ctx)
}

func putBool(tx *gorm.DB, key string, value bool, actorID string) error {
	raw, _ := json.Marshal(value)
	var by any
	if actorID != "" {
		by = actorID
	}
	return tx.Exec(`
		INSERT INTO platform_settings (key, value, updated_at, updated_by)
		VALUES (?, ?::jsonb, now(), ?)
		ON CONFLICT (key) DO UPDATE
		SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
		key, string(raw), by).Error
}
