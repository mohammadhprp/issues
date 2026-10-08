package model

import (
	"time"
)

// ProjectIssueCounter backs atomic per-project issue numbering.
type ProjectIssueCounter struct {
	ProjectID  string `gorm:"column:project_id;type:uuid;primaryKey" json:"project_id"`
	LastNumber int64  `gorm:"column:last_number;not null;default:0" json:"last_number"`
}

// TableName pins the table name.
func (ProjectIssueCounter) TableName() string { return "project_issue_counters" }

// Issue is the central object of the system.
type Issue struct {
	Base
	WorkspaceID     string     `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	ProjectID       string     `gorm:"column:project_id;type:uuid;not null" json:"project_id"`
	Number          int64      `gorm:"column:number;not null" json:"number"`
	Key             string     `gorm:"column:key;not null" json:"key"`
	Title           string     `gorm:"column:title;not null" json:"title"`
	Description     *string    `gorm:"column:description" json:"description"`
	DescriptionText *string    `gorm:"column:description_text" json:"-"`
	Type            string     `gorm:"column:type;not null;default:task" json:"type"`
	StatusID        string     `gorm:"column:status_id;type:uuid;not null" json:"status_id"`
	Priority        string     `gorm:"column:priority;not null;default:medium" json:"priority"`
	AssigneeID      *string    `gorm:"column:assignee_id;type:uuid" json:"assignee_id"`
	ReporterID      *string    `gorm:"column:reporter_id;type:uuid" json:"reporter_id"`
	SprintID        *string    `gorm:"column:sprint_id;type:uuid" json:"sprint_id"`
	EpicID          *string    `gorm:"column:epic_id;type:uuid" json:"epic_id"`
	ParentID        *string    `gorm:"column:parent_id;type:uuid" json:"parent_id"`
	StoryPoints     *float64   `gorm:"column:story_points" json:"story_points"`
	Estimate        *float64   `gorm:"column:estimate" json:"estimate"`
	StartDate       *time.Time `gorm:"column:start_date;type:date" json:"start_date"`
	DueDate         *time.Time `gorm:"column:due_date;type:date" json:"due_date"`
	Environment     *string    `gorm:"column:environment" json:"environment"`
	Position        float64    `gorm:"column:position;not null;default:1000" json:"position"`
	InBacklog       bool       `gorm:"column:in_backlog;not null;default:true" json:"in_backlog"`
	CompletedAt     *time.Time `gorm:"column:completed_at" json:"completed_at"`
	DeletedAt       *time.Time `gorm:"column:deleted_at" json:"deleted_at"`
}

// IssueLabel is the issue↔label join table.
type IssueLabel struct {
	IssueID string `gorm:"column:issue_id;type:uuid;primaryKey" json:"issue_id"`
	LabelID string `gorm:"column:label_id;type:uuid;primaryKey" json:"label_id"`
}

// TableName pins the table name.
func (IssueLabel) TableName() string { return "issue_labels" }

// IssueAssignee is an additional assignee beyond the primary one.
type IssueAssignee struct {
	IssueID string `gorm:"column:issue_id;type:uuid;primaryKey" json:"issue_id"`
	UserID  string `gorm:"column:user_id;type:uuid;primaryKey" json:"user_id"`
}

// TableName pins the table name.
func (IssueAssignee) TableName() string { return "issue_assignees" }

// IssueWatcher subscribes a user to an issue.
type IssueWatcher struct {
	IssueID string `gorm:"column:issue_id;type:uuid;primaryKey" json:"issue_id"`
	UserID  string `gorm:"column:user_id;type:uuid;primaryKey" json:"user_id"`
}

// TableName pins the table name.
func (IssueWatcher) TableName() string { return "issue_watchers" }

// IssueLink is a typed relationship between two issues.
type IssueLink struct {
	Base
	IssueID       string  `gorm:"column:issue_id;type:uuid;not null" json:"issue_id"`
	LinkedIssueID string  `gorm:"column:linked_issue_id;type:uuid;not null" json:"linked_issue_id"`
	Relation      string  `gorm:"column:relation;not null" json:"relation"`
	CreatedBy     *string `gorm:"column:created_by;type:uuid" json:"created_by"`
}

// TableName pins the table name.
func (IssueLink) TableName() string { return "issue_links" }

// IssueComment is a comment on an issue.
type IssueComment struct {
	Base
	IssueID   string     `gorm:"column:issue_id;type:uuid;not null" json:"issue_id"`
	AuthorID  string     `gorm:"column:author_id;type:uuid;not null" json:"author_id"`
	Body      string     `gorm:"column:body;not null" json:"body"`
	EditedAt  *time.Time `gorm:"column:edited_at" json:"edited_at"`
	DeletedAt *time.Time `gorm:"column:deleted_at" json:"deleted_at"`
}

// TableName pins the table name.
func (IssueComment) TableName() string { return "issue_comments" }

// File is an uploaded object stored in S3-compatible storage.
type File struct {
	Base
	WorkspaceID      string  `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	ProjectID        *string `gorm:"column:project_id;type:uuid" json:"project_id"`
	ObjectKey        string  `gorm:"column:object_key;not null" json:"object_key"`
	OriginalFilename string  `gorm:"column:original_filename;not null" json:"original_filename"`
	MimeType         string  `gorm:"column:mime_type;not null" json:"mime_type"`
	SizeBytes        int64   `gorm:"column:size_bytes;not null" json:"size_bytes"`
	UploaderID       *string `gorm:"column:uploader_id;type:uuid" json:"uploader_id"`
	EntityType       *string `gorm:"column:entity_type" json:"entity_type"`
	EntityID         *string `gorm:"column:entity_id;type:uuid" json:"entity_id"`
	Uploaded         bool    `gorm:"column:uploaded;not null;default:false" json:"uploaded"`
}

// IssueAttachment links a file to an issue.
type IssueAttachment struct {
	Base
	IssueID   string  `gorm:"column:issue_id;type:uuid;not null" json:"issue_id"`
	FileID    string  `gorm:"column:file_id;type:uuid;not null" json:"file_id"`
	CreatedBy *string `gorm:"column:created_by;type:uuid" json:"created_by"`
}

// TableName pins the table name.
func (IssueAttachment) TableName() string { return "issue_attachments" }
