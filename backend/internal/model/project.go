package model

import "time"

// Project groups issues, sprints, statuses and wiki pages.
type Project struct {
	Base
	WorkspaceID      string     `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	Name             string     `gorm:"column:name;not null" json:"name"`
	Key              string     `gorm:"column:key;not null" json:"key"`
	Description      *string    `gorm:"column:description" json:"description"`
	Icon             *string    `gorm:"column:icon" json:"icon"`
	LeadID           *string    `gorm:"column:lead_id;type:uuid" json:"lead_id"`
	ProductOwnerID   *string    `gorm:"column:product_owner_id;type:uuid" json:"product_owner_id"`
	ProjectManagerID *string    `gorm:"column:project_manager_id;type:uuid" json:"project_manager_id"`
	Status           string     `gorm:"column:status;not null;default:active" json:"status"`
	CreatedBy        *string    `gorm:"column:created_by;type:uuid" json:"created_by"`
	DeletedAt        *time.Time `gorm:"column:deleted_at" json:"deleted_at"`
}

// ProjectMember links a user to a project with a project role.
type ProjectMember struct {
	Base
	ProjectID string `gorm:"column:project_id;type:uuid;not null" json:"project_id"`
	UserID    string `gorm:"column:user_id;type:uuid;not null" json:"user_id"`
	Role      string `gorm:"column:role;not null;default:member" json:"role"`
}

// TableName pins the table name.
func (ProjectMember) TableName() string { return "project_members" }

// ProjectStatus is a workflow column. Category drives all reporting logic.
type ProjectStatus struct {
	Base
	ProjectID  string `gorm:"column:project_id;type:uuid;not null" json:"project_id"`
	Name       string `gorm:"column:name;not null" json:"name"`
	Category   string `gorm:"column:category;not null" json:"category"`
	Color      string `gorm:"column:color;not null;default:gray" json:"color"`
	Position   int    `gorm:"column:position;not null;default:0" json:"position"`
	IsDefault  bool   `gorm:"column:is_default;not null;default:false" json:"is_default"`
	IsTerminal bool   `gorm:"column:is_terminal;not null;default:false" json:"is_terminal"`
}

// TableName pins the table name.
func (ProjectStatus) TableName() string { return "project_statuses" }

// ProjectLabel is a project-scoped label.
type ProjectLabel struct {
	Base
	ProjectID   string  `gorm:"column:project_id;type:uuid;not null" json:"project_id"`
	Name        string  `gorm:"column:name;not null" json:"name"`
	Color       string  `gorm:"column:color;not null;default:gray" json:"color"`
	Description *string `gorm:"column:description" json:"description"`
}

// TableName pins the table name.
func (ProjectLabel) TableName() string { return "project_labels" }
