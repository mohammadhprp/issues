package model

import "time"

// User is a person with an account.
type User struct {
	Base
	Email        string  `gorm:"column:email;not null" json:"email"`
	Name         string  `gorm:"column:name;not null" json:"name"`
	PasswordHash string  `gorm:"column:password_hash;not null" json:"-"`
	AvatarURL    *string `gorm:"column:avatar_url" json:"avatar_url"`
	Timezone     string  `gorm:"column:timezone;not null;default:UTC" json:"timezone"`
	IsActive     bool    `gorm:"column:is_active;not null;default:true" json:"is_active"`
	IsSuperAdmin bool    `gorm:"column:is_super_admin;not null;default:false" json:"is_super_admin"`
}

// Session is a server-side login session. Only the token hash is stored.
type Session struct {
	Base
	UserID     string    `gorm:"column:user_id;type:uuid;not null" json:"user_id"`
	TokenHash  string    `gorm:"column:token_hash;not null" json:"-"`
	UserAgent  *string   `gorm:"column:user_agent" json:"user_agent"`
	IP         *string   `gorm:"column:ip" json:"ip"`
	ExpiresAt  time.Time `gorm:"column:expires_at;not null" json:"expires_at"`
	LastSeenAt time.Time `gorm:"column:last_seen_at" json:"last_seen_at"`
}

// TableName pins the table name.
func (Session) TableName() string { return "sessions" }

// PasswordReset is a single-use password reset token.
type PasswordReset struct {
	Base
	UserID    string     `gorm:"column:user_id;type:uuid;not null" json:"user_id"`
	TokenHash string     `gorm:"column:token_hash;not null" json:"-"`
	ExpiresAt time.Time  `gorm:"column:expires_at;not null" json:"expires_at"`
	UsedAt    *time.Time `gorm:"column:used_at" json:"used_at"`
}

// TableName pins the table name.
func (PasswordReset) TableName() string { return "password_resets" }
