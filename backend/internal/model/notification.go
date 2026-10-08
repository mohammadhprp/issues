package model

import "time"

// Notification is an in-app notification.
type Notification struct {
	Base
	UserID      string     `gorm:"column:user_id;type:uuid;not null" json:"user_id"`
	WorkspaceID *string    `gorm:"column:workspace_id;type:uuid" json:"workspace_id"`
	Type        string     `gorm:"column:type;not null" json:"type"`
	Title       string     `gorm:"column:title;not null" json:"title"`
	Body        *string    `gorm:"column:body" json:"body"`
	EntityType  *string    `gorm:"column:entity_type" json:"entity_type"`
	EntityID    *string    `gorm:"column:entity_id;type:uuid" json:"entity_id"`
	ActorID     *string    `gorm:"column:actor_id;type:uuid" json:"actor_id"`
	ReadAt      *time.Time `gorm:"column:read_at" json:"read_at"`
}

// NotificationPreference controls delivery per event type.
type NotificationPreference struct {
	Base
	UserID    string `gorm:"column:user_id;type:uuid;not null" json:"user_id"`
	EventType string `gorm:"column:event_type;not null" json:"event_type"`
	InApp     bool   `gorm:"column:in_app;not null;default:true" json:"in_app"`
	Email     bool   `gorm:"column:email;not null;default:false" json:"email"`
}

// TableName pins the table name.
func (NotificationPreference) TableName() string { return "notification_preferences" }

// NotificationDelivery records a provider send attempt.
type NotificationDelivery struct {
	Base
	NotificationID string     `gorm:"column:notification_id;type:uuid;not null" json:"notification_id"`
	Provider       string     `gorm:"column:provider;not null" json:"provider"`
	Status         string     `gorm:"column:status;not null;default:pending" json:"status"`
	Error          *string    `gorm:"column:error" json:"error"`
	SentAt         *time.Time `gorm:"column:sent_at" json:"sent_at"`
}

// TableName pins the table name.
func (NotificationDelivery) TableName() string { return "notification_deliveries" }
