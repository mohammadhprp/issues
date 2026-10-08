package sprint

import (
	"context"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/activity"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"gorm.io/gorm"
)

// Service implements sprint lifecycle and planning rules.
type Service struct {
	repo     *Repository
	db       *gorm.DB
	activity *activity.Recorder
	outbox   *outbox.Enqueuer
}

// NewService builds the sprint service.
func NewService(repo *Repository, db *gorm.DB, recorder *activity.Recorder, enq *outbox.Enqueuer) *Service {
	return &Service{repo: repo, db: db, activity: recorder, outbox: enq}
}

// SprintDTO is the API representation of a sprint.
type SprintDTO struct {
	ID                   string     `json:"id"`
	ProjectID            string     `json:"project_id"`
	Name                 string     `json:"name"`
	Goal                 *string    `json:"goal"`
	StartDate            *time.Time `json:"start_date"`
	EndDate              *time.Time `json:"end_date"`
	Status               string     `json:"status"`
	CreatedBy            *string    `json:"created_by"`
	StartedAt            *time.Time `json:"started_at"`
	CompletedAt          *time.Time `json:"completed_at"`
	IssueCount           int        `json:"issue_count"`
	CompletedCount       int        `json:"completed_count"`
	StoryPointsCommitted float64    `json:"story_points_committed"`
	StoryPointsCompleted float64    `json:"story_points_completed"`
	CreatedAt            time.Time  `json:"created_at"`
	UpdatedAt            time.Time  `json:"updated_at"`
}

// DTO converts a raw sprint row to the API representation.
func (row SprintRow) DTO() SprintDTO {
	return SprintDTO{
		ID: row.ID, ProjectID: row.ProjectID, Name: row.Name, Goal: row.Goal,
		StartDate: row.StartDate, EndDate: row.EndDate, Status: row.Status,
		CreatedBy: row.CreatedBy, StartedAt: row.StartedAt, CompletedAt: row.CompletedAt,
		IssueCount: row.IssueCount, CompletedCount: row.CompletedCount,
		StoryPointsCommitted: row.StoryPointsCommitted, StoryPointsCompleted: row.StoryPointsCompleted,
		CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
	}
}

// List returns every sprint for a project.
func (s *Service) List(ctx context.Context, projectID string) ([]SprintDTO, error) {
	rows, err := s.repo.ListByProject(ctx, projectID)
	if err != nil {
		return nil, err
	}
	out := make([]SprintDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.DTO())
	}
	return out, nil
}

// Get returns a single sprint.
func (s *Service) Get(ctx context.Context, id string) (*SprintDTO, error) {
	row, err := s.repo.GetRow(ctx, id)
	if err != nil {
		return nil, err
	}
	dto := row.DTO()
	return &dto, nil
}

// Create adds a planned sprint to a project.
func (s *Service) Create(ctx context.Context, actorID, projectID, name, goal string, startDate, endDate *time.Time) (*SprintDTO, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, apperr.Invalid("invalid_name", "Sprint name is required")
	}
	if err := ValidateDates(startDate, endDate); err != nil {
		return nil, err
	}
	wsID, err := s.repo.WorkspaceForProject(ctx, projectID)
	if err != nil {
		return nil, err
	}
	sp := &model.Sprint{
		ProjectID: projectID, Name: name, StartDate: startDate, EndDate: endDate,
		Status: "planned", CreatedBy: &actorID,
	}
	if strings.TrimSpace(goal) != "" {
		sp.Goal = &goal
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.WithTx(tx).Create(ctx, sp); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: wsID, ProjectID: &projectID, ActorID: &actorID,
			EventType: activity.EventSprintCreated,
			Metadata:  map[string]any{"sprint_id": sp.ID, "name": name},
		})
	})
	if err != nil {
		return nil, err
	}
	return s.Get(ctx, sp.ID)
}

// Update patches mutable sprint fields. Name/Goal/Dates are the only editable fields.
func (s *Service) Update(ctx context.Context, actorID, sprintID string, fields map[string]any) (*SprintDTO, error) {
	sp, err := s.repo.Get(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	if sp.Status == "completed" {
		return nil, apperr.Conflict("sprint_completed", "Completed sprints are read-only")
	}
	if len(fields) == 0 {
		return s.Get(ctx, sprintID)
	}
	wsID, err := s.repo.WorkspaceForProject(ctx, sp.ProjectID)
	if err != nil {
		return nil, err
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.WithTx(tx).Update(ctx, sprintID, fields); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: wsID, ProjectID: &sp.ProjectID, ActorID: &actorID,
			EventType: activity.EventSprintUpdated,
			Metadata:  map[string]any{"sprint_id": sprintID},
		})
	})
	if err != nil {
		return nil, err
	}
	return s.Get(ctx, sprintID)
}

// Start transitions a planned sprint to active. Exactly one sprint may be active per
// project, and starting snapshots the committed story points.
func (s *Service) Start(ctx context.Context, actorID, sprintID string, startDate, endDate time.Time) (*SprintDTO, error) {
	sp, err := s.repo.Get(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	if sp.Status != "planned" {
		return nil, apperr.Conflict("invalid_sprint_state", "Only a planned sprint can be started")
	}
	sd, ed := startDate, endDate
	if err := ValidateDates(&sd, &ed); err != nil {
		return nil, err
	}
	if active, err := s.repo.ActiveForProject(ctx, sp.ProjectID); err != nil {
		return nil, err
	} else if active != nil {
		return nil, apperr.Conflict("sprint_active", "This project already has an active sprint")
	}
	wsID, err := s.repo.WorkspaceForProject(ctx, sp.ProjectID)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		txr := s.repo.WithTx(tx)
		if err := txr.Update(ctx, sprintID, map[string]any{
			"status": "active", "started_at": now, "start_date": sd, "end_date": ed,
		}); err != nil {
			return err
		}
		// Snapshot the commitment so reports are immune to later point edits.
		if err := txr.SnapshotCommitted(ctx, sprintID); err != nil {
			return err
		}
		if err := s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: wsID, ProjectID: &sp.ProjectID, ActorID: &actorID,
			EventType: activity.EventSprintStarted,
			Metadata:  map[string]any{"sprint_id": sprintID},
		}); err != nil {
			return err
		}
		// Daily snapshots are produced by the worker (docs/metrics.md, spec §44).
		return s.outbox.Enqueue(ctx, tx, outbox.Event{
			AggregateType: "sprint", AggregateID: &sprintID,
			EventType: outbox.EventSprintSnapshot,
			Payload:   map[string]any{"sprint_id": sprintID},
		})
	})
	if err != nil {
		if isUniqueViolation(err) {
			return nil, apperr.Conflict("sprint_active", "This project already has an active sprint")
		}
		return nil, err
	}
	return s.Get(ctx, sprintID)
}

// CompleteResult describes where unfinished work went after completing a sprint.
type CompleteResult struct {
	Sprint      SprintDTO `json:"sprint"`
	MovedTo     string    `json:"moved_to"`
	MovedIssues int64     `json:"moved_issues"`
	Destination *string   `json:"destination_sprint_id,omitempty"`
}

// Complete marks a sprint completed and moves every non-terminal issue according to
// moveUnfinishedTo: "backlog", "next_sprint" or "sprint:<id>".
func (s *Service) Complete(ctx context.Context, actorID, sprintID, moveUnfinishedTo string) (*CompleteResult, error) {
	sp, err := s.repo.Get(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	if sp.Status != "active" {
		return nil, apperr.Conflict("invalid_sprint_state", "Only an active sprint can be completed")
	}
	kind, destID, err := ParseMoveTarget(moveUnfinishedTo)
	if err != nil {
		return nil, err
	}

	var dest *model.Sprint
	switch kind {
	case "backlog":
	case "next_sprint":
		dest, err = s.repo.NextPlanned(ctx, sp.ProjectID)
		if err != nil {
			return nil, err
		}
		if dest == nil {
			return nil, apperr.Conflict("no_next_sprint", "There is no planned sprint to move unfinished issues to")
		}
		destID = &dest.ID
	case "sprint":
		if *destID == sprintID {
			return nil, apperr.Invalid("invalid_destination", "Cannot move unfinished issues to the sprint being completed")
		}
		dest, err = s.repo.Get(ctx, *destID)
		if err != nil {
			return nil, err
		}
		if dest.ProjectID != sp.ProjectID {
			return nil, apperr.Invalid("invalid_destination", "Destination sprint belongs to another project")
		}
	}

	wsID, err := s.repo.WorkspaceForProject(ctx, sp.ProjectID)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	var moved int64
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		txr := s.repo.WithTx(tx)
		if kind == "backlog" {
			moved, err = txr.MoveUnfinishedToBacklog(ctx, sprintID, sp.ProjectID)
		} else {
			moved, err = txr.MoveUnfinishedToSprint(ctx, sprintID, sp.ProjectID, *destID, dest.Status == "active")
		}
		if err != nil {
			return err
		}
		if err := txr.Update(ctx, sprintID, map[string]any{
			"status": "completed", "completed_at": now,
		}); err != nil {
			return err
		}
		if err := s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: wsID, ProjectID: &sp.ProjectID, ActorID: &actorID,
			EventType: activity.EventSprintCompleted,
			Metadata: map[string]any{
				"sprint_id": sprintID, "move_unfinished_to": moveUnfinishedTo,
				"moved_issues": moved,
			},
		}); err != nil {
			return err
		}
		return s.outbox.Enqueue(ctx, tx, outbox.Event{
			AggregateType: "sprint", AggregateID: &sprintID,
			EventType: outbox.EventSprintSnapshot,
			Payload:   map[string]any{"sprint_id": sprintID, "final": true},
		})
	})
	if err != nil {
		return nil, err
	}
	dto, err := s.Get(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	movedTo := kind
	if kind == "sprint" {
		movedTo = "sprint:" + *destID
	}
	return &CompleteResult{Sprint: *dto, MovedTo: movedTo, MovedIssues: moved, Destination: destID}, nil
}

// AddIssues adds issues to a sprint, keeping sprint_issues and issues.sprint_id in
// sync and marking additions after the sprint started.
func (s *Service) AddIssues(ctx context.Context, actorID, sprintID string, issueIDs []string) (*SprintDTO, error) {
	sp, err := s.repo.Get(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	if sp.Status == "completed" {
		return nil, apperr.Conflict("sprint_completed", "Completed sprints are read-only")
	}
	if len(issueIDs) == 0 {
		return s.Get(ctx, sprintID)
	}
	issues, err := s.repo.IssuesInProject(ctx, sp.ProjectID, issueIDs)
	if err != nil {
		return nil, err
	}
	if len(issues) != len(UniqueStrings(issueIDs)) {
		return nil, apperr.Invalid("invalid_issue", "Some issues do not belong to this project")
	}
	wsID, err := s.repo.WorkspaceForProject(ctx, sp.ProjectID)
	if err != nil {
		return nil, err
	}
	active := sp.Status == "active"
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		txr := s.repo.WithTx(tx)
		for _, issue := range issues {
			var committed *float64
			if active {
				committed = issue.StoryPoints
			}
			if err := txr.UpsertSprintIssue(ctx, sprintID, issue.ID, active, committed); err != nil {
				return err
			}
			if err := s.activity.Record(ctx, tx, activity.Event{
				WorkspaceID: wsID, ProjectID: &sp.ProjectID, IssueID: &issue.ID, ActorID: &actorID,
				EventType: activity.EventIssueFieldChanged, Field: strPtr("sprint_id"),
				NewValue: &sprintID,
				Metadata: map[string]any{"sprint_id": sprintID, "added_after_start": active},
			}); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.Get(ctx, sprintID)
}

// RemoveIssue removes an issue from a sprint and returns it to the backlog.
func (s *Service) RemoveIssue(ctx context.Context, actorID, sprintID, issueID string) error {
	sp, err := s.repo.Get(ctx, sprintID)
	if err != nil {
		return err
	}
	if sp.Status == "completed" {
		return apperr.Conflict("sprint_completed", "Completed sprints are read-only")
	}
	wsID, err := s.repo.WorkspaceForProject(ctx, sp.ProjectID)
	if err != nil {
		return err
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.WithTx(tx).RemoveSprintIssue(ctx, sprintID, issueID); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: wsID, ProjectID: &sp.ProjectID, IssueID: &issueID, ActorID: &actorID,
			EventType: activity.EventIssueFieldChanged, Field: strPtr("sprint_id"),
			NewValue: nil, Metadata: map[string]any{"sprint_id": nil},
		})
	})
}

// BurndownPoint is one day of a burndown chart.
type BurndownPoint struct {
	Date      string  `json:"date"`
	Remaining float64 `json:"remaining"`
	Completed float64 `json:"completed"`
	Ideal     float64 `json:"ideal"`
}

// Burndown is the burndown series for a sprint.
type Burndown struct {
	Points []BurndownPoint `json:"points"`
}

// Burndown returns the sprint's burndown series. It prefers the persisted daily
// snapshots (sprint_metric_snapshots) and otherwise derives an ideal line from the
// committed points across the sprint date range (docs/metrics.md).
func (s *Service) Burndown(ctx context.Context, sprintID string) (*Burndown, error) {
	sp, err := s.repo.Get(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	snaps, err := s.repo.Snapshots(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	committed, err := s.repo.CommittedPoints(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	completed, err := s.repo.CompletedPoints(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	return BuildBurndown(committed, completed, sp.StartDate, sp.EndDate, snaps, time.Now().UTC()), nil
}

// BuildBurndown is the pure burndown calculation, kept separate so it can be unit
// tested without a database.
func BuildBurndown(committed, completed float64, start, end *time.Time, snaps []model.SprintMetricSnapshot, today time.Time) *Burndown {
	points := make([]BurndownPoint, 0)

	if len(snaps) > 0 {
		total := committed
		for _, sn := range snaps {
			if sn.TotalPoints > total {
				total = sn.TotalPoints
			}
		}
		days := SprintDays(start, end, today, true)
		for i, sn := range snaps {
			ideal := IdealAt(total, i, len(days))
			points = append(points, BurndownPoint{
				Date:      sn.SnapshotDate.UTC().Format("2006-01-02"),
				Remaining: sn.RemainingPoints,
				Completed: sn.CompletedPoints,
				Ideal:     ideal,
			})
		}
		return &Burndown{Points: points}
	}

	if start == nil || end == nil {
		return &Burndown{Points: points}
	}
	days := SprintDays(start, end, today, false)
	n := len(days)
	for i, d := range days {
		ideal := IdealAt(committed, i, n)
		remaining := ideal
		if i == n-1 {
			remaining = committed - completed
			if remaining < 0 {
				remaining = 0
			}
		}
		done := committed - remaining
		if done < 0 {
			done = 0
		}
		points = append(points, BurndownPoint{
			Date:      d.Format("2006-01-02"),
			Remaining: remaining,
			Completed: done,
			Ideal:     ideal,
		})
	}
	return &Burndown{Points: points}
}

// IdealAt returns the ideal remaining points on day i of an n-day sprint.
func IdealAt(committed float64, i, n int) float64 {
	if n <= 1 {
		return 0
	}
	if i < 0 {
		i = 0
	}
	if i > n-1 {
		i = n - 1
	}
	return committed * float64(n-1-i) / float64(n-1)
}

// SprintDays returns each calendar day from start to end inclusive. When capAtToday
// is true and today falls before end, the range stops at today.
func SprintDays(start, end *time.Time, today time.Time, capAtToday bool) []time.Time {
	if start == nil || end == nil {
		return nil
	}
	from := dateOnly(*start)
	to := dateOnly(*end)
	if capAtToday {
		t := dateOnly(today)
		if t.Before(to) {
			to = t
		}
	}
	if to.Before(from) {
		return nil
	}
	var days []time.Time
	for d := from; !d.After(to); d = d.AddDate(0, 0, 1) {
		days = append(days, d)
	}
	return days
}

func dateOnly(t time.Time) time.Time {
	y, m, d := t.UTC().Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// ParseMoveTarget parses the move_unfinished_to value into a kind and optional id.
func ParseMoveTarget(v string) (kind string, id *string, err error) {
	v = strings.TrimSpace(v)
	switch {
	case v == "" || v == "backlog":
		return "backlog", nil, nil
	case v == "next_sprint":
		return "next_sprint", nil, nil
	case strings.HasPrefix(v, "sprint:"):
		raw := strings.TrimPrefix(v, "sprint:")
		if strings.TrimSpace(raw) == "" {
			return "", nil, apperr.Invalid("invalid_move_target", "move_unfinished_to must be backlog, next_sprint or sprint:<id>")
		}
		return "sprint", &raw, nil
	default:
		return "", nil, apperr.Invalid("invalid_move_target", "move_unfinished_to must be backlog, next_sprint or sprint:<id>")
	}
}

// ValidateDates ensures both sprint bounds are set and ordered.
func ValidateDates(start, end *time.Time) error {
	if start == nil || end == nil {
		return apperr.Invalid("missing_dates", "Sprint start and end dates are required")
	}
	if end.Before(*start) {
		return apperr.Invalid("invalid_dates", "Sprint end date must be on or after the start date")
	}
	return nil
}

// UniqueStrings returns the non-empty distinct values in their original order.
func UniqueStrings(in []string) []string {
	seen := make(map[string]struct{}, len(in))
	out := make([]string, 0, len(in))
	for _, v := range in {
		if v == "" {
			continue
		}
		if _, ok := seen[v]; ok {
			continue
		}
		seen[v] = struct{}{}
		out = append(out, v)
	}
	return out
}

func strPtr(s string) *string { return &s }
