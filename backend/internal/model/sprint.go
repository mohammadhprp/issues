package model

import "time"

// Sprint (called a cycle internally) is a time-boxed unit of work.
type Sprint struct {
	Base
	ProjectID   string     `gorm:"column:project_id;type:uuid;not null" json:"project_id"`
	Name        string     `gorm:"column:name;not null" json:"name"`
	Goal        *string    `gorm:"column:goal" json:"goal"`
	StartDate   *time.Time `gorm:"column:start_date;type:date" json:"start_date"`
	EndDate     *time.Time `gorm:"column:end_date;type:date" json:"end_date"`
	Status      string     `gorm:"column:status;not null;default:planned" json:"status"`
	CreatedBy   *string    `gorm:"column:created_by;type:uuid" json:"created_by"`
	StartedAt   *time.Time `gorm:"column:started_at" json:"started_at"`
	CompletedAt *time.Time `gorm:"column:completed_at" json:"completed_at"`
}

// SprintIssue links an issue to a sprint.
type SprintIssue struct {
	Base
	SprintID        string    `gorm:"column:sprint_id;type:uuid;not null" json:"sprint_id"`
	IssueID         string    `gorm:"column:issue_id;type:uuid;not null" json:"issue_id"`
	AddedAt         time.Time `gorm:"column:added_at" json:"added_at"`
	AddedAfterStart bool      `gorm:"column:added_after_start;not null;default:false" json:"added_after_start"`
	CommittedPoints *float64  `gorm:"column:committed_points" json:"committed_points"`
}

// TableName pins the table name.
func (SprintIssue) TableName() string { return "sprint_issues" }

// SprintMetricSnapshot is one daily snapshot per active sprint, used for burndown.
type SprintMetricSnapshot struct {
	Base
	SprintID        string    `gorm:"column:sprint_id;type:uuid;not null" json:"sprint_id"`
	SnapshotDate    time.Time `gorm:"column:snapshot_date;type:date;not null" json:"snapshot_date"`
	TotalPoints     float64   `gorm:"column:total_points;not null;default:0" json:"total_points"`
	CompletedPoints float64   `gorm:"column:completed_points;not null;default:0" json:"completed_points"`
	RemainingPoints float64   `gorm:"column:remaining_points;not null;default:0" json:"remaining_points"`
}

// TableName pins the table name.
func (SprintMetricSnapshot) TableName() string { return "sprint_metric_snapshots" }
