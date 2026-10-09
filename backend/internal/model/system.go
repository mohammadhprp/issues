package model

import (
	"time"

	"gorm.io/datatypes"
)

// ActivityEvent is a structured mutation event for the activity timeline.
type ActivityEvent struct {
	Base
	WorkspaceID string         `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	ProjectID   *string        `gorm:"column:project_id;type:uuid" json:"project_id"`
	IssueID     *string        `gorm:"column:issue_id;type:uuid" json:"issue_id"`
	ActorID     *string        `gorm:"column:actor_id;type:uuid" json:"actor_id"`
	EventType   string         `gorm:"column:event_type;not null" json:"event_type"`
	Field       *string        `gorm:"column:field" json:"field"`
	OldValue    *string        `gorm:"column:old_value" json:"old_value"`
	NewValue    *string        `gorm:"column:new_value" json:"new_value"`
	Metadata    datatypes.JSON `gorm:"column:metadata;type:jsonb;not null;default:'{}'::jsonb" json:"metadata"`
}

// TableName pins the table name.
func (ActivityEvent) TableName() string { return "activity_events" }

// OutboxEvent is a transactional outbox entry.
type OutboxEvent struct {
	Base
	AggregateType string         `gorm:"column:aggregate_type;not null" json:"aggregate_type"`
	AggregateID   *string        `gorm:"column:aggregate_id;type:uuid" json:"aggregate_id"`
	EventType     string         `gorm:"column:event_type;not null" json:"event_type"`
	Payload       datatypes.JSON `gorm:"column:payload;type:jsonb;not null;default:'{}'::jsonb" json:"payload"`
	Attempts      int            `gorm:"column:attempts;not null;default:0" json:"attempts"`
	AvailableAt   time.Time      `gorm:"column:available_at" json:"available_at"`
	ProcessedAt   *time.Time     `gorm:"column:processed_at" json:"processed_at"`
	LastError     *string        `gorm:"column:last_error" json:"last_error"`
}

// TableName pins the table name.
func (OutboxEvent) TableName() string { return "outbox_events" }

// Job is a PostgreSQL-backed background job.
type Job struct {
	Base
	Kind        string         `gorm:"column:kind;not null" json:"kind"`
	Payload     datatypes.JSON `gorm:"column:payload;type:jsonb;not null;default:'{}'::jsonb" json:"payload"`
	Status      string         `gorm:"column:status;not null;default:queued" json:"status"`
	RunAt       time.Time      `gorm:"column:run_at" json:"run_at"`
	Attempts    int            `gorm:"column:attempts;not null;default:0" json:"attempts"`
	MaxAttempts int            `gorm:"column:max_attempts;not null;default:5" json:"max_attempts"`
	LockedAt    *time.Time     `gorm:"column:locked_at" json:"locked_at"`
	LockedBy    *string        `gorm:"column:locked_by" json:"locked_by"`
	LastError   *string        `gorm:"column:last_error" json:"last_error"`
	FinishedAt  *time.Time     `gorm:"column:finished_at" json:"finished_at"`
}

// TableName pins the table name.
func (Job) TableName() string { return "jobs" }

// PlatformSetting is a runtime platform-wide setting edited by super admins.
type PlatformSetting struct {
	Key       string         `gorm:"column:key;primaryKey" json:"key"`
	Value     datatypes.JSON `gorm:"column:value;type:jsonb;not null" json:"value"`
	UpdatedAt time.Time      `gorm:"column:updated_at;autoUpdateTime" json:"updated_at"`
	UpdatedBy *string        `gorm:"column:updated_by;type:uuid" json:"updated_by"`
}

// TableName pins the table name.
func (PlatformSetting) TableName() string { return "platform_settings" }
