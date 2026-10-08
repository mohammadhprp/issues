package model

// Team is a cross-project group of members.
type Team struct {
	Base
	WorkspaceID string  `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	Name        string  `gorm:"column:name;not null" json:"name"`
	Key         *string `gorm:"column:key" json:"key"`
	Description *string `gorm:"column:description" json:"description"`
	Icon        *string `gorm:"column:icon" json:"icon"`
	LeadID      *string `gorm:"column:lead_id;type:uuid" json:"lead_id"`
}

// TeamMember links a user to a team.
type TeamMember struct {
	Base
	TeamID string `gorm:"column:team_id;type:uuid;not null" json:"team_id"`
	UserID string `gorm:"column:user_id;type:uuid;not null" json:"user_id"`
	Role   string `gorm:"column:role;not null;default:member" json:"role"`
}

// TableName pins the table name.
func (TeamMember) TableName() string { return "team_members" }
