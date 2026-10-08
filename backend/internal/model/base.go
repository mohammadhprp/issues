// Package model contains the GORM models. They map to the schema created by the SQL
// migrations in db/migrations, which remain the single source of truth for the schema.
package model

import (
	"time"

	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
)

// Base provides a UUID primary key with automatic generation and timestamps.
// Models embed it; GORM promotes the BeforeCreate hook.
type Base struct {
	ID        string    `gorm:"column:id;type:uuid;primaryKey" json:"id"`
	CreatedAt time.Time `gorm:"column:created_at;autoCreateTime" json:"created_at"`
	UpdatedAt time.Time `gorm:"column:updated_at;autoUpdateTime" json:"updated_at"`
}

// BeforeCreate assigns a UUID when the caller did not set one.
func (b *Base) BeforeCreate(tx *gorm.DB) error {
	if b.ID == "" {
		b.ID = ids.New()
	}
	return nil
}

// StrOrNil returns a pointer to s, or nil when s is empty.
func StrOrNil(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// Deref returns the pointed-to string, or "" when nil.
func Deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
