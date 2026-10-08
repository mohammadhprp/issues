package model

import (
	"time"

	"gorm.io/datatypes"
)

// Workspace is the top-level tenant.
type Workspace struct {
	Base
	Name        string  `gorm:"column:name;not null" json:"name"`
	Slug        string  `gorm:"column:slug;not null" json:"slug"`
	Description *string `gorm:"column:description" json:"description"`
	Icon        *string `gorm:"column:icon" json:"icon"`
	OwnerID     string  `gorm:"column:owner_id;type:uuid;not null" json:"owner_id"`
}

// WorkspaceMember links a user to a workspace with a role.
type WorkspaceMember struct {
	Base
	WorkspaceID string `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	UserID      string `gorm:"column:user_id;type:uuid;not null" json:"user_id"`
	Role        string `gorm:"column:role;not null;default:member" json:"role"`
	Status      string `gorm:"column:status;not null;default:active" json:"status"`
}

// WorkspaceInvite is a pending email invitation.
type WorkspaceInvite struct {
	Base
	WorkspaceID string     `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	Email       string     `gorm:"column:email;not null" json:"email"`
	Role        string     `gorm:"column:role;not null;default:member" json:"role"`
	TokenHash   string     `gorm:"column:token_hash;not null" json:"-"`
	InvitedBy   *string    `gorm:"column:invited_by;type:uuid" json:"invited_by"`
	ExpiresAt   time.Time  `gorm:"column:expires_at;not null" json:"expires_at"`
	AcceptedAt  *time.Time `gorm:"column:accepted_at" json:"accepted_at"`
}

// WorkspaceSetting holds per-workspace configuration including SMTP secrets.
type WorkspaceSetting struct {
	WorkspaceID   string         `gorm:"column:workspace_id;type:uuid;primaryKey" json:"workspace_id"`
	SMTPConfig    datatypes.JSON `gorm:"column:smtp_config;type:jsonb" json:"smtp_config"`
	Notifications datatypes.JSON `gorm:"column:notifications;type:jsonb;not null;default:'{}'::jsonb" json:"notifications"`
	Settings      datatypes.JSON `gorm:"column:settings;type:jsonb;not null;default:'{}'::jsonb" json:"settings"`
	UpdatedAt     time.Time      `gorm:"column:updated_at;autoUpdateTime" json:"updated_at"`
}

// TableName pins the table name.
func (WorkspaceSetting) TableName() string { return "workspace_settings" }
