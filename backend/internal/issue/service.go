package issue

import (
	"context"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/activity"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
)

// ---------------------------------------------------------------- DTOs ------

// IssueSummary is the list/board representation of an issue. It deliberately
// omits the description to keep list payloads small.
type IssueSummary struct {
	ID             string               `json:"id"`
	Key            string               `json:"key"`
	Number         int64                `json:"number"`
	ProjectID      string               `json:"project_id"`
	Title          string               `json:"title"`
	Type           string               `json:"type"`
	Status         model.ProjectStatus  `json:"status"`
	Priority       string               `json:"priority"`
	Assignee       *model.UserDTO       `json:"assignee"`
	Reporter       *model.UserDTO       `json:"reporter"`
	SprintID       *string              `json:"sprint_id"`
	EpicID         *string              `json:"epic_id"`
	ParentID       *string              `json:"parent_id"`
	StoryPoints    *float64             `json:"story_points"`
	DueDate        *time.Time           `json:"due_date"`
	Labels         []model.ProjectLabel `json:"labels"`
	SubtaskTotal   int                  `json:"subtask_total"`
	SubtaskDone    int                  `json:"subtask_done"`
	CodeLinksCount int                  `json:"code_links_count"`
	CompletedAt    *time.Time           `json:"completed_at"`
	CreatedAt      time.Time            `json:"created_at"`
	UpdatedAt      time.Time            `json:"updated_at"`
}

// IssueDetail is the full issue representation, including description and
// related collections.
type IssueDetail struct {
	IssueSummary
	Description *string         `json:"description"`
	Environment *string         `json:"environment"`
	StartDate   *time.Time      `json:"start_date"`
	Estimate    *float64        `json:"estimate"`
	Watchers    []model.UserDTO `json:"watchers"`
	Links       []IssueLinkDTO  `json:"links"`
	Attachments []AttachmentDTO `json:"attachments"`
	CodeLinks   []CodeLinkDTO   `json:"code_links"`
}

// IssueLinkDTO is a typed relationship to another issue.
type IssueLinkDTO struct {
	ID       string       `json:"id"`
	Relation string       `json:"relation"`
	Issue    IssueSummary `json:"issue"`
}

// IssueCommentDTO is a comment with its author.
type IssueCommentDTO struct {
	ID        string         `json:"id"`
	IssueID   string         `json:"issue_id"`
	Author    *model.UserDTO `json:"author"`
	Body      string         `json:"body"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	Edited    bool           `json:"edited"`
}

// AttachmentDTO is a file attached to an issue.
type AttachmentDTO struct {
	ID         string         `json:"id"`
	Filename   string         `json:"filename"`
	MimeType   string         `json:"mime_type"`
	SizeBytes  int64          `json:"size_bytes"`
	URL        string         `json:"url"`
	UploadedBy *model.UserDTO `json:"uploaded_by"`
	CreatedAt  time.Time      `json:"created_at"`
}

// CodeLinkDTO is a provider-neutral linked PR/MR.
type CodeLinkDTO struct {
	ID           string     `json:"id"`
	Provider     string     `json:"provider"`
	Kind         string     `json:"kind"`
	State        string     `json:"state"`
	IsDraft      bool       `json:"is_draft"`
	Number       int        `json:"number"`
	Title        string     `json:"title"`
	URL          *string    `json:"url"`
	AuthorName   *string    `json:"author_name"`
	AuthorAvatar *string    `json:"author_avatar"`
	SourceBranch *string    `json:"source_branch"`
	BaseBranch   *string    `json:"base_branch"`
	Repository   *string    `json:"repository"`
	OpenedAt     *time.Time `json:"opened_at"`
	UpdatedAt    *time.Time `json:"updated_at"`
	MergedAt     *time.Time `json:"merged_at"`
	ClosedAt     *time.Time `json:"closed_at"`
}

// BoardResponse groups issue summaries by status column.
type BoardResponse struct {
	Statuses []model.ProjectStatus     `json:"statuses"`
	Issues   map[string][]IssueSummary `json:"issues"`
}

// CreateInput carries a new issue's fields.
type CreateInput struct {
	Title       string
	Description *string
	Type        string
	StatusID    string
	Priority    string
	AssigneeID  *string
	ReporterID  *string
	SprintID    *string
	EpicID      *string
	ParentID    *string
	StoryPoints *float64
	Estimate    *float64
	StartDate   *string
	DueDate     *string
	Environment *string
	LabelIDs    []string
}

// UpdateInput carries a partial update. Pointer fields are applied only when set.
// Empty strings clear nullable fields (assignee, sprint, epic, parent, dates).
type UpdateInput struct {
	Title       *string
	Description *string
	Type        *string
	StatusID    *string
	Priority    *string
	AssigneeID  *string
	ReporterID  *string
	SprintID    *string
	EpicID      *string
	ParentID    *string
	StoryPoints *float64
	Estimate    *float64
	StartDate   *string
	DueDate     *string
	Environment *string
	LabelIDs    *[]string
}

// ---------------------------------------------------------------- Service ---

// Service implements issue business rules. It owns transactions and records
// activity plus outbox events inside them.
type Service struct {
	repo     *Repository
	db       *gorm.DB
	activity *activity.Recorder
	outbox   *outbox.Enqueuer
}

// NewService builds the issue service.
func NewService(repo *Repository, db *gorm.DB, recorder *activity.Recorder, enq *outbox.Enqueuer) *Service {
	return &Service{repo: repo, db: db, activity: recorder, outbox: enq}
}

// ListIssues returns filtered issue summaries plus an optional next cursor.
func (s *Service) ListIssues(ctx context.Context, projectID, actorID string, f Filters) ([]IssueSummary, *string, error) {
	issues, next, err := s.repo.ListIssues(ctx, projectID, f, actorID)
	if err != nil {
		return nil, nil, err
	}
	summaries, err := s.repo.AssembleSummaries(ctx, issues)
	if err != nil {
		return nil, nil, err
	}
	return summaries, next, nil
}

// Board returns the project board with issues grouped by status.
func (s *Service) Board(ctx context.Context, projectID string) (*BoardResponse, error) {
	statuses, err := s.repo.ListStatuses(ctx, projectID)
	if err != nil {
		return nil, err
	}
	issues, err := s.repo.ListIssuesByProject(ctx, projectID)
	if err != nil {
		return nil, err
	}
	summaries, err := s.repo.AssembleSummaries(ctx, issues)
	if err != nil {
		return nil, err
	}
	grouped := make(map[string][]IssueSummary, len(statuses))
	for _, st := range statuses {
		grouped[st.ID] = []IssueSummary{}
	}
	for _, sum := range summaries {
		grouped[sum.Status.ID] = append(grouped[sum.Status.ID], sum)
	}
	return &BoardResponse{Statuses: statuses, Issues: grouped}, nil
}

// Resolve looks up an issue by UUID or key.
func (s *Service) Resolve(ctx context.Context, ref string) (*model.Issue, error) {
	return s.repo.GetIssueByRef(ctx, ref)
}

// GetIssue returns the full detail for an issue id.
func (s *Service) GetIssue(ctx context.Context, issueID string) (*IssueDetail, error) {
	i, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	return s.detail(ctx, i)
}

// CreateIssue creates an issue with an atomically generated key.
func (s *Service) CreateIssue(ctx context.Context, projectID, actorID string, in CreateInput) (*IssueDetail, error) {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, apperr.Invalid("invalid_title", "Title is required")
	}
	typ := in.Type
	if typ == "" {
		typ = "task"
	}
	if !validTypes[typ] {
		return nil, apperr.Invalid("invalid_type", "Invalid issue type '"+typ+"'")
	}
	prio := in.Priority
	if prio == "" {
		prio = "medium"
	}
	if !validPriorities[prio] {
		return nil, apperr.Invalid("invalid_priority", "Invalid priority '"+prio+"'")
	}

	project, err := s.repo.GetProject(ctx, projectID)
	if err != nil {
		return nil, err
	}
	status, err := s.resolveStatus(ctx, projectID, in.StatusID)
	if err != nil {
		return nil, err
	}

	issue := &model.Issue{
		ID:          ids.New(),
		WorkspaceID: project.WorkspaceID,
		ProjectID:   projectID,
		Title:       title,
		Type:        typ,
		StatusID:    status.ID,
		Priority:    prio,
		AssigneeID:  nilIfEmptyPtr(in.AssigneeID),
		SprintID:    nilIfEmptyPtr(in.SprintID),
		EpicID:      nilIfEmptyPtr(in.EpicID),
		ParentID:    nilIfEmptyPtr(in.ParentID),
		StoryPoints: in.StoryPoints,
		Estimate:    in.Estimate,
		Environment: nilIfEmptyPtr(in.Environment),
		InBacklog:   nilIfEmptyPtr(in.SprintID) == nil,
	}
	if in.Description != nil {
		desc := *in.Description
		text := StripHTML(desc)
		issue.Description = &desc
		issue.DescriptionText = &text
	}
	reporter := actorID
	if in.ReporterID != nil && *in.ReporterID != "" {
		reporter = *in.ReporterID
	}
	issue.ReporterID = &reporter
	if start, err := ParseDate(derefOr(in.StartDate)); err != nil {
		return nil, err
	} else {
		issue.StartDate = start
	}
	if due, err := ParseDate(derefOr(in.DueDate)); err != nil {
		return nil, err
	} else {
		issue.DueDate = due
	}

	workspaceID := project.WorkspaceID
	projectIDCopy := projectID
	issueID := issue.ID

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		number, err := s.repo.NextIssueNumber(ctx, tx, projectID)
		if err != nil {
			return err
		}
		issue.Number = number
		issue.Key = FormatIssueKey(project.Key, number)
		maxPos, err := s.repo.MaxPosition(ctx, projectID, status.ID)
		if err != nil {
			return err
		}
		issue.Position = ComputePosition(nil, nil, maxPos)
		if err := s.repo.CreateIssue(ctx, tx, issue); err != nil {
			return err
		}
		if issue.SprintID != nil {
			if err := s.repo.SyncSprintMembership(ctx, tx, issue.ID, issue.SprintID); err != nil {
				return err
			}
		}
		for _, labelID := range in.LabelIDs {
			if err := s.repo.AddIssueLabel(ctx, tx, issue.ID, labelID); err != nil {
				return err
			}
		}
		if issue.ReporterID != nil {
			if err := s.repo.AddWatcher(ctx, tx, issue.ID, *issue.ReporterID); err != nil {
				return err
			}
		}
		if err := s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: workspaceID, ProjectID: &projectIDCopy, IssueID: &issueID,
			ActorID: &actorID, EventType: activity.EventIssueCreated,
			Metadata: map[string]any{"key": issue.Key, "type": issue.Type},
		}); err != nil {
			return err
		}
		if issue.AssigneeID != nil {
			if err := s.notify(ctx, tx, issue, "issue_assigned", []string{*issue.AssigneeID}, actorID, true); err != nil {
				return err
			}
		}
		if issue.Description != nil {
			return s.notifyMentions(ctx, tx, issue, *issue.Description, actorID)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetIssue(ctx, issue.ID)
}

// UpdateIssue applies a partial update and records per-field activity.
func (s *Service) UpdateIssue(ctx context.Context, issueID, actorID string, in UpdateInput) (*IssueDetail, error) {
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	fields := map[string]any{}
	var events []activity.Event
	var assigneeChanged *string
	descriptionChanged := false

	addField := func(name string, old, new string) {
		events = append(events, activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID, EventType: activity.EventIssueFieldChanged,
			Field: strPtr(name), OldValue: strPtrOrNil(old), NewValue: strPtrOrNil(new),
		})
	}

	if in.Title != nil {
		t := strings.TrimSpace(*in.Title)
		if t == "" {
			return nil, apperr.Invalid("invalid_title", "Title cannot be empty")
		}
		if t != issue.Title {
			fields["title"] = t
			addField("title", issue.Title, t)
		}
	}
	if in.Description != nil {
		fields["description"] = *in.Description
		fields["description_text"] = StripHTML(*in.Description)
		descriptionChanged = *in.Description != deref(issue.Description)
		addField("description", deref(issue.Description), *in.Description)
	}
	if in.Type != nil {
		if !validTypes[*in.Type] {
			return nil, apperr.Invalid("invalid_type", "Invalid issue type '"+*in.Type+"'")
		}
		if *in.Type != issue.Type {
			fields["type"] = *in.Type
			addField("type", issue.Type, *in.Type)
		}
	}
	if in.Priority != nil {
		if !validPriorities[*in.Priority] {
			return nil, apperr.Invalid("invalid_priority", "Invalid priority '"+*in.Priority+"'")
		}
		if *in.Priority != issue.Priority {
			fields["priority"] = *in.Priority
			addField("priority", issue.Priority, *in.Priority)
		}
	}
	if in.StatusID != nil {
		status, err := s.resolveStatus(ctx, issue.ProjectID, *in.StatusID)
		if err != nil {
			return nil, err
		}
		if status.ID != issue.StatusID {
			completed := CompletedAtFor(status.IsTerminal, issue.CompletedAt, now)
			fields["status_id"] = status.ID
			fields["completed_at"] = completed
			events = append(events, activity.Event{
				WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
				ActorID: &actorID, EventType: activity.EventIssueStatusChanged,
				Field: strPtr("status_id"), OldValue: strPtrOrNil(issue.StatusID), NewValue: strPtr(status.ID),
				Metadata: map[string]any{"category": status.Category, "is_terminal": status.IsTerminal},
			})
		}
	}
	if in.AssigneeID != nil {
		newID := nilIfEmpty(*in.AssigneeID)
		if !strPtrEq(newID, issue.AssigneeID) {
			fields["assignee_id"] = newID
			addField("assignee_id", deref(issue.AssigneeID), deref(newID))
			assigneeChanged = newID
		}
	}
	if in.ReporterID != nil {
		newID := nilIfEmpty(*in.ReporterID)
		if !strPtrEq(newID, issue.ReporterID) {
			fields["reporter_id"] = newID
			addField("reporter_id", deref(issue.ReporterID), deref(newID))
		}
	}
	if in.SprintID != nil {
		newID := nilIfEmpty(*in.SprintID)
		if !strPtrEq(newID, issue.SprintID) {
			fields["sprint_id"] = newID
			fields["in_backlog"] = newID == nil
			addField("sprint_id", deref(issue.SprintID), deref(newID))
		}
	}
	if in.EpicID != nil {
		newID := nilIfEmpty(*in.EpicID)
		if !strPtrEq(newID, issue.EpicID) {
			fields["epic_id"] = newID
			addField("epic_id", deref(issue.EpicID), deref(newID))
		}
	}
	if in.ParentID != nil {
		newID := nilIfEmpty(*in.ParentID)
		if !strPtrEq(newID, issue.ParentID) {
			fields["parent_id"] = newID
			addField("parent_id", deref(issue.ParentID), deref(newID))
		}
	}
	if in.StoryPoints != nil {
		fields["story_points"] = *in.StoryPoints
	}
	if in.Estimate != nil {
		fields["estimate"] = *in.Estimate
	}
	if in.StartDate != nil {
		d, err := ParseDate(*in.StartDate)
		if err != nil {
			return nil, err
		}
		fields["start_date"] = d
	}
	if in.DueDate != nil {
		d, err := ParseDate(*in.DueDate)
		if err != nil {
			return nil, err
		}
		fields["due_date"] = d
	}
	if in.Environment != nil {
		fields["environment"] = nilIfEmpty(*in.Environment)
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if len(fields) > 0 {
			fields["updated_at"] = now
			if err := s.repo.UpdateIssue(ctx, tx, issue.ID, fields); err != nil {
				return err
			}
		}
		if _, changed := fields["sprint_id"]; changed {
			if err := s.repo.SyncSprintMembership(ctx, tx, issue.ID, nilIfEmpty(deref(in.SprintID))); err != nil {
				return err
			}
		}
		if in.LabelIDs != nil {
			if err := s.repo.RemoveAllIssueLabels(ctx, tx, issue.ID); err != nil {
				return err
			}
			for _, labelID := range *in.LabelIDs {
				if err := s.repo.AddIssueLabel(ctx, tx, issue.ID, labelID); err != nil {
					return err
				}
			}
			events = append(events, activity.Event{
				WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
				ActorID: &actorID, EventType: activity.EventIssueFieldChanged,
				Field: strPtr("labels"),
			})
		}
		for _, ev := range events {
			if err := s.activity.Record(ctx, tx, ev); err != nil {
				return err
			}
		}
		if assigneeChanged != nil {
			if err := s.notify(ctx, tx, issue, "issue_assigned", []string{*assigneeChanged}, actorID, true); err != nil {
				return err
			}
		}
		if descriptionChanged {
			return s.notifyMentions(ctx, tx, issue, *in.Description, actorID)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetIssue(ctx, issue.ID)
}

// DeleteIssue soft-deletes (archives) an issue.
func (s *Service) DeleteIssue(ctx context.Context, issueID, actorID string) error {
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.SoftDeleteIssue(ctx, tx, issue.ID, now); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID, EventType: activity.EventIssueDeleted,
			Metadata: map[string]any{"key": issue.Key},
		})
	})
}

// SetStatus moves an issue to a status, maintaining completed_at.
func (s *Service) SetStatus(ctx context.Context, issueID, actorID, statusID string) (*IssueSummary, error) {
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	status, err := s.repo.GetStatus(ctx, statusID)
	if err != nil {
		return nil, err
	}
	if status.ProjectID != issue.ProjectID {
		return nil, apperr.Invalid("invalid_status", "Status does not belong to this project")
	}
	now := time.Now().UTC()
	fields := map[string]any{
		"status_id":    status.ID,
		"completed_at": CompletedAtFor(status.IsTerminal, issue.CompletedAt, now),
		"updated_at":   now,
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.UpdateIssue(ctx, tx, issue.ID, fields); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID, EventType: activity.EventIssueStatusChanged,
			Field: strPtr("status_id"), OldValue: strPtrOrNil(issue.StatusID), NewValue: strPtr(status.ID),
			Metadata: map[string]any{"category": status.Category, "is_terminal": status.IsTerminal},
		})
	})
	if err != nil {
		return nil, err
	}
	return s.summary(ctx, issue.ID)
}

// SetPosition moves an issue within (or into) a status column using midpoint
// insertion, renormalizing the column when positions collide.
func (s *Service) SetPosition(ctx context.Context, issueID, actorID, statusID string, beforeID, afterID *string) (*IssueSummary, error) {
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	targetStatusID := statusID
	if targetStatusID == "" {
		targetStatusID = issue.StatusID
	}
	status, err := s.repo.GetStatus(ctx, targetStatusID)
	if err != nil {
		return nil, err
	}
	if status.ProjectID != issue.ProjectID {
		return nil, apperr.Invalid("invalid_status", "Status does not belong to this project")
	}

	now := time.Now().UTC()
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var beforePos, afterPos *float64
		if beforeID != nil && *beforeID != "" {
			b, err := s.repo.GetIssue(ctx, *beforeID)
			if err != nil {
				return err
			}
			beforePos = &b.Position
		}
		if afterID != nil && *afterID != "" {
			a, err := s.repo.GetIssue(ctx, *afterID)
			if err != nil {
				return err
			}
			afterPos = &a.Position
		}
		maxPos, err := s.repo.MaxPosition(ctx, issue.ProjectID, status.ID)
		if err != nil {
			return err
		}
		newPos := ComputePosition(beforePos, afterPos, maxPos)
		if beforePos != nil && afterPos != nil && NeedsRenormalize(*beforePos, *afterPos, newPos) {
			if err := s.repo.RenormalizeColumn(ctx, tx, issue.ProjectID, status.ID); err != nil {
				return err
			}
			b, err := s.repo.GetIssue(ctx, *beforeID)
			if err != nil {
				return err
			}
			a, err := s.repo.GetIssue(ctx, *afterID)
			if err != nil {
				return err
			}
			newPos = Midpoint(b.Position, a.Position)
		}
		fields := map[string]any{
			"status_id":    status.ID,
			"position":     newPos,
			"completed_at": CompletedAtFor(status.IsTerminal, issue.CompletedAt, now),
			"updated_at":   now,
		}
		if err := s.repo.UpdateIssue(ctx, tx, issue.ID, fields); err != nil {
			return err
		}
		event := activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID,
		}
		if status.ID != issue.StatusID {
			event.EventType = activity.EventIssueStatusChanged
			event.Field = strPtr("status_id")
			event.OldValue = strPtrOrNil(issue.StatusID)
			event.NewValue = strPtr(status.ID)
			event.Metadata = map[string]any{"category": status.Category, "is_terminal": status.IsTerminal}
		} else {
			event.EventType = activity.EventIssueFieldChanged
			event.Field = strPtr("position")
		}
		return s.activity.Record(ctx, tx, event)
	})
	if err != nil {
		return nil, err
	}
	return s.summary(ctx, issue.ID)
}

// BulkProject resolves the common project for a set of issue ids so the handler
// can authorize before mutating.
func (s *Service) BulkProject(ctx context.Context, issueIDs []string) (string, error) {
	if len(issueIDs) == 0 {
		return "", apperr.Invalid("no_issues", "issue_ids is required")
	}
	issues, err := s.repo.GetIssuesByIDs(ctx, issueIDs)
	if err != nil {
		return "", err
	}
	if len(issues) == 0 {
		return "", apperr.NotFound("issue_not_found", "No matching issues")
	}
	projectID := issues[0].ProjectID
	for _, i := range issues {
		if i.ProjectID != projectID {
			return "", apperr.Invalid("mixed_projects", "Bulk operations require issues from a single project")
		}
	}
	return projectID, nil
}

// Bulk applies one operation to many issues in a single transaction.
func (s *Service) Bulk(ctx context.Context, actorID, op string, issueIDs []string, value any) (int, error) {
	issues, err := s.repo.GetIssuesByIDs(ctx, issueIDs)
	if err != nil {
		return 0, err
	}
	if len(issues) == 0 {
		return 0, apperr.NotFound("issue_not_found", "No matching issues")
	}
	now := time.Now().UTC()

	var status *model.ProjectStatus
	if op == "status" {
		sid, ok := asString(value)
		if !ok || sid == "" {
			return 0, apperr.Invalid("invalid_value", "status requires a status_id value")
		}
		status, err = s.repo.GetStatus(ctx, sid)
		if err != nil {
			return 0, err
		}
	}
	if op == "priority" {
		p, ok := asString(value)
		if !ok || !validPriorities[p] {
			return 0, apperr.Invalid("invalid_value", "priority requires a valid priority value")
		}
	}
	if op == "assign" {
		if value != nil {
			if _, ok := asString(value); !ok {
				return 0, apperr.Invalid("invalid_value", "assign requires a user id or null")
			}
		}
	}
	if op == "label" {
		lid, ok := asString(value)
		if !ok || lid == "" {
			return 0, apperr.Invalid("invalid_value", "label requires a label id value")
		}
	}
	if op == "sprint" {
		if value != nil {
			if _, ok := asString(value); !ok {
				return 0, apperr.Invalid("invalid_value", "sprint requires a sprint id or null")
			}
		}
	}

	count := 0
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for i := range issues {
			issue := &issues[i]
			if status != nil && status.ProjectID != issue.ProjectID {
				return apperr.Invalid("invalid_status", "Status does not belong to the issues' project")
			}
			if err := s.bulkApply(ctx, tx, issue, actorID, op, value, status, now); err != nil {
				return err
			}
			count++
		}
		return nil
	})
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (s *Service) bulkApply(ctx context.Context, tx *gorm.DB, issue *model.Issue, actorID, op string, value any, status *model.ProjectStatus, now time.Time) error {
	fields := map[string]any{"updated_at": now}
	event := activity.Event{
		WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
		ActorID: &actorID, EventType: activity.EventIssueFieldChanged,
	}

	switch op {
	case "status":
		fields["status_id"] = status.ID
		fields["completed_at"] = CompletedAtFor(status.IsTerminal, issue.CompletedAt, now)
		event.EventType = activity.EventIssueStatusChanged
		event.Field = strPtr("status_id")
		event.OldValue = strPtrOrNil(issue.StatusID)
		event.NewValue = strPtr(status.ID)
		event.Metadata = map[string]any{"category": status.Category, "is_terminal": status.IsTerminal}
	case "priority":
		p, _ := asString(value)
		fields["priority"] = p
		event.Field = strPtr("priority")
		event.OldValue = strPtr(issue.Priority)
		event.NewValue = strPtr(p)
	case "assign":
		assignee := optionalString(value)
		fields["assignee_id"] = assignee
		event.Field = strPtr("assignee_id")
		event.OldValue = nilIfEmptyPtr(issue.AssigneeID)
		event.NewValue = nilIfEmptyPtr(assignee)
	case "label":
		lid, _ := asString(value)
		if err := s.repo.AddIssueLabel(ctx, tx, issue.ID, lid); err != nil {
			return err
		}
		event.Field = strPtr("labels")
		event.NewValue = strPtr(lid)
	case "sprint":
		sprintID := optionalString(value)
		fields["sprint_id"] = sprintID
		fields["in_backlog"] = sprintID == nil
		event.Field = strPtr("sprint_id")
		event.OldValue = nilIfEmptyPtr(issue.SprintID)
		event.NewValue = nilIfEmptyPtr(sprintID)
	case "delete":
		if err := s.repo.SoftDeleteIssue(ctx, tx, issue.ID, now); err != nil {
			return err
		}
		event.EventType = activity.EventIssueDeleted
		event.Metadata = map[string]any{"key": issue.Key}
	default:
		return apperr.Invalid("invalid_op", "Unsupported bulk operation '"+op+"'")
	}

	if op != "delete" {
		if err := s.repo.UpdateIssue(ctx, tx, issue.ID, fields); err != nil {
			return err
		}
	}
	if op == "sprint" {
		if err := s.repo.SyncSprintMembership(ctx, tx, issue.ID, optionalString(value)); err != nil {
			return err
		}
	}
	if err := s.activity.Record(ctx, tx, event); err != nil {
		return err
	}
	if op == "assign" {
		if a := optionalString(value); a != nil {
			return s.notify(ctx, tx, issue, "issue_assigned", []string{*a}, actorID, true)
		}
	}
	return nil
}

// ---------------------------------------------------------------- comments ---

// ListComments returns an issue's comments.
func (s *Service) ListComments(ctx context.Context, issueID string, limit int) ([]IssueCommentDTO, error) {
	rows, err := s.repo.ListComments(ctx, issueID, limit)
	if err != nil {
		return nil, err
	}
	authorIDs := make([]string, 0, len(rows))
	for _, c := range rows {
		authorIDs = append(authorIDs, c.AuthorID)
	}
	users, err := s.repo.UsersByIDs(ctx, authorIDs)
	if err != nil {
		return nil, err
	}
	out := make([]IssueCommentDTO, 0, len(rows))
	for _, c := range rows {
		out = append(out, commentDTO(c, users))
	}
	return out, nil
}

// CreateComment adds a comment and notifies watchers.
func (s *Service) CreateComment(ctx context.Context, issueID, actorID, body string) (*IssueCommentDTO, error) {
	body = strings.TrimSpace(body)
	if body == "" {
		return nil, apperr.Invalid("invalid_body", "Comment body is required")
	}
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	comment := &model.IssueComment{
		ID: ids.New(), IssueID: issueID, AuthorID: actorID, Body: body,
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.CreateComment(ctx, tx, comment); err != nil {
			return err
		}
		if err := s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID, EventType: activity.EventCommentAdded,
			Metadata: map[string]any{"comment_id": comment.ID},
		}); err != nil {
			return err
		}
		recipients := s.commentRecipients(ctx, issue)
		mentioned := s.mentionRecipients(ctx, issue, body)
		if len(mentioned) > 0 {
			if err := s.notify(ctx, tx, issue, "issue_mentioned", mentioned, actorID, true); err != nil {
				return err
			}
		}
		return s.notify(ctx, tx, issue, "issue_commented", removeIDs(recipients, mentioned), actorID, false)
	})
	if err != nil {
		return nil, err
	}
	users, _ := s.repo.UsersByIDs(ctx, []string{actorID})
	dto := commentDTO(*comment, users)
	return &dto, nil
}

// UpdateComment edits the caller's own comment.
func (s *Service) UpdateComment(ctx context.Context, issueID, commentID, actorID, body string) (*IssueCommentDTO, error) {
	body = strings.TrimSpace(body)
	if body == "" {
		return nil, apperr.Invalid("invalid_body", "Comment body is required")
	}
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	comment, err := s.repo.GetComment(ctx, commentID)
	if err != nil {
		return nil, err
	}
	if comment.IssueID != issueID {
		return nil, apperr.NotFound("comment_not_found", "Comment not found")
	}
	if comment.AuthorID != actorID {
		return nil, apperr.Forbidden("not_comment_author", "You can only edit your own comments")
	}
	now := time.Now().UTC()
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.UpdateComment(ctx, tx, commentID, body, now); err != nil {
			return err
		}
		if err := s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID, EventType: activity.EventCommentEdited,
			Metadata: map[string]any{"comment_id": commentID},
		}); err != nil {
			return err
		}
		return s.notifyMentions(ctx, tx, issue, body, actorID)
	})
	if err != nil {
		return nil, err
	}
	comment.Body = body
	comment.EditedAt = &now
	users, _ := s.repo.UsersByIDs(ctx, []string{comment.AuthorID})
	dto := commentDTO(*comment, users)
	return &dto, nil
}

// DeleteComment soft-deletes the caller's own comment.
func (s *Service) DeleteComment(ctx context.Context, issueID, commentID, actorID string) error {
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return err
	}
	comment, err := s.repo.GetComment(ctx, commentID)
	if err != nil {
		return err
	}
	if comment.IssueID != issueID {
		return apperr.NotFound("comment_not_found", "Comment not found")
	}
	if comment.AuthorID != actorID {
		return apperr.Forbidden("not_comment_author", "You can only delete your own comments")
	}
	now := time.Now().UTC()
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.SoftDeleteComment(ctx, tx, commentID, now); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID, EventType: activity.EventCommentDeleted,
			Metadata: map[string]any{"comment_id": commentID},
		})
	})
}

// ---------------------------------------------------------------- links ------

// CreateLink adds a typed relation and its inverse.
func (s *Service) CreateLink(ctx context.Context, issueID, actorID, linkedIssueID, relation string) (*IssueLinkDTO, error) {
	if !validRelations[relation] {
		return nil, apperr.Invalid("invalid_relation", "Invalid relation '"+relation+"'")
	}
	if linkedIssueID == issueID {
		return nil, apperr.Invalid("self_link", "An issue cannot be linked to itself")
	}
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	linked, err := s.repo.GetIssue(ctx, linkedIssueID)
	if err != nil {
		return nil, err
	}
	if linked.ProjectID != issue.ProjectID {
		return nil, apperr.Invalid("cross_project_link", "Linked issues must belong to the same project")
	}

	link := &model.IssueLink{
		ID: ids.New(), IssueID: issue.ID, LinkedIssueID: linked.ID,
		Relation: relation, CreatedBy: &actorID,
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.CreateLink(ctx, tx, link); err != nil {
			return err
		}
		inverse := &model.IssueLink{
			ID: ids.New(), IssueID: linked.ID, LinkedIssueID: issue.ID,
			Relation: InverseRelation(relation), CreatedBy: &actorID,
		}
		if err := s.repo.CreateLink(ctx, tx, inverse); err != nil {
			return err
		}
		if relation == "parent" {
			if err := s.repo.SetParent(ctx, tx, linked.ID, &issue.ID); err != nil {
				return err
			}
		}
		if relation == "child" {
			if err := s.repo.SetParent(ctx, tx, issue.ID, &linked.ID); err != nil {
				return err
			}
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID, EventType: activity.EventLinkAdded,
			Field: strPtr("links"), NewValue: strPtr(linked.Key),
			Metadata: map[string]any{"link_id": link.ID, "linked_issue_id": linked.ID, "relation": relation},
		})
	})
	if err != nil {
		return nil, err
	}
	linkedSummary, err := s.summary(ctx, linked.ID)
	if err != nil {
		return nil, err
	}
	return &IssueLinkDTO{ID: link.ID, Relation: relation, Issue: *linkedSummary}, nil
}

// DeleteLink removes a typed relation and its inverse.
func (s *Service) DeleteLink(ctx context.Context, issueID, linkID, actorID string) error {
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return err
	}
	link, err := s.repo.GetLink(ctx, linkID)
	if err != nil {
		return err
	}
	if link.IssueID != issueID {
		return apperr.NotFound("link_not_found", "Link not found")
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.DeleteLink(ctx, tx, link.ID); err != nil {
			return err
		}
		if err := s.repo.DeleteLinkByPair(ctx, tx, link.LinkedIssueID, link.IssueID, InverseRelation(link.Relation)); err != nil {
			return err
		}
		if link.Relation == "parent" {
			if err := s.repo.SetParent(ctx, tx, link.LinkedIssueID, nil); err != nil {
				return err
			}
		}
		if link.Relation == "child" {
			if err := s.repo.SetParent(ctx, tx, link.IssueID, nil); err != nil {
				return err
			}
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID, EventType: activity.EventLinkRemoved,
			Field: strPtr("links"), OldValue: strPtr(link.LinkedIssueID),
			Metadata: map[string]any{"link_id": link.ID, "relation": link.Relation},
		})
	})
}

// ---------------------------------------------------------------- activity ---

// Activity returns the issue's activity timeline.
func (s *Service) Activity(ctx context.Context, issueID string, limit int) ([]activity.Entry, error) {
	return activity.ListForIssue(ctx, s.db, issueID, limit)
}

// ---------------------------------------------------------------- attachments

// AddAttachment links an uploaded file to an issue.
func (s *Service) AddAttachment(ctx context.Context, issueID, actorID, fileID string) (*AttachmentDTO, error) {
	if fileID == "" {
		return nil, apperr.Invalid("invalid_file", "file_id is required")
	}
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	file, err := s.repo.GetFile(ctx, fileID)
	if err != nil {
		return nil, err
	}
	attachment := &model.IssueAttachment{
		ID: ids.New(), IssueID: issue.ID, FileID: file.ID, CreatedBy: &actorID,
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.CreateAttachment(ctx, tx, attachment); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
			ActorID: &actorID, EventType: activity.EventAttachmentAdded,
			Metadata: map[string]any{"file_id": file.ID, "filename": file.OriginalFilename},
		})
	})
	if err != nil {
		return nil, err
	}
	var uploader *model.UserDTO
	if file.UploaderID != nil {
		users, _ := s.repo.UsersByIDs(ctx, []string{*file.UploaderID})
		if u, ok := users[*file.UploaderID]; ok {
			uploader = &u
		}
	}
	return &AttachmentDTO{
		ID: attachment.ID, Filename: file.OriginalFilename, MimeType: file.MimeType,
		SizeBytes: file.SizeBytes, URL: "/api/v1/files/" + file.ID + "/download",
		UploadedBy: uploader, CreatedAt: attachment.CreatedAt,
	}, nil
}

// CodeLinks returns linked PRs/MRs for an issue.
func (s *Service) CodeLinks(ctx context.Context, issueID string) ([]CodeLinkDTO, error) {
	rows, err := s.repo.CodeLinksForIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	out := make([]CodeLinkDTO, 0, len(rows))
	for _, r := range rows {
		out = append(out, CodeLinkDTO{
			ID: r.ID, Provider: r.Provider, Kind: r.Kind, State: r.State, IsDraft: r.IsDraft,
			Number: r.Number, Title: r.Title, URL: r.URL, AuthorName: r.AuthorName,
			AuthorAvatar: r.AuthorAvatar, SourceBranch: r.SourceBranch, BaseBranch: r.BaseBranch,
			Repository: r.Repository, OpenedAt: r.OpenedAt, UpdatedAt: r.UpdatedAt,
			MergedAt: r.MergedAt, ClosedAt: r.ClosedAt,
		})
	}
	return out, nil
}

// ---------------------------------------------------------------- internals --

func (s *Service) resolveStatus(ctx context.Context, projectID, statusID string) (*model.ProjectStatus, error) {
	if statusID == "" {
		return s.repo.DefaultStatus(ctx, projectID)
	}
	status, err := s.repo.GetStatus(ctx, statusID)
	if err != nil {
		return nil, err
	}
	if status.ProjectID != projectID {
		return nil, apperr.Invalid("invalid_status", "Status does not belong to this project")
	}
	return status, nil
}

func (s *Service) summary(ctx context.Context, issueID string) (*IssueSummary, error) {
	i, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return nil, err
	}
	summaries, err := s.repo.AssembleSummaries(ctx, []model.Issue{*i})
	if err != nil {
		return nil, err
	}
	if len(summaries) == 0 {
		return nil, apperr.NotFound("issue_not_found", "Issue not found")
	}
	return &summaries[0], nil
}

func (s *Service) detail(ctx context.Context, issue *model.Issue) (*IssueDetail, error) {
	summaries, err := s.repo.AssembleSummaries(ctx, []model.Issue{*issue})
	if err != nil {
		return nil, err
	}
	if len(summaries) == 0 {
		return nil, apperr.NotFound("issue_not_found", "Issue not found")
	}
	d := &IssueDetail{
		IssueSummary: summaries[0],
		Description:  issue.Description,
		Environment:  issue.Environment,
		StartDate:    issue.StartDate,
		Estimate:     issue.Estimate,
	}

	watcherIDs, err := s.repo.WatcherIDs(ctx, issue.ID)
	if err != nil {
		return nil, err
	}
	watchers, err := s.repo.UsersByIDs(ctx, watcherIDs)
	if err != nil {
		return nil, err
	}
	d.Watchers = make([]model.UserDTO, 0, len(watcherIDs))
	for _, id := range watcherIDs {
		if u, ok := watchers[id]; ok {
			d.Watchers = append(d.Watchers, u)
		}
	}

	links, err := s.repo.LinksForIssue(ctx, issue.ID)
	if err != nil {
		return nil, err
	}
	linkedIDs := make([]string, 0, len(links))
	for _, l := range links {
		linkedIDs = append(linkedIDs, l.LinkedIssueID)
	}
	linkedIssues, err := s.repo.GetIssuesByIDs(ctx, linkedIDs)
	if err != nil {
		return nil, err
	}
	linkedSummaries, err := s.repo.AssembleSummaries(ctx, linkedIssues)
	if err != nil {
		return nil, err
	}
	byID := make(map[string]IssueSummary, len(linkedSummaries))
	for _, ls := range linkedSummaries {
		byID[ls.ID] = ls
	}
	d.Links = make([]IssueLinkDTO, 0, len(links))
	for _, l := range links {
		d.Links = append(d.Links, IssueLinkDTO{ID: l.ID, Relation: l.Relation, Issue: byID[l.LinkedIssueID]})
	}

	attachments, err := s.repo.AttachmentsForIssue(ctx, issue.ID)
	if err != nil {
		return nil, err
	}
	uploaderIDs := make([]string, 0, len(attachments))
	for _, a := range attachments {
		if a.UploaderID != nil {
			uploaderIDs = append(uploaderIDs, *a.UploaderID)
		}
	}
	uploaders, err := s.repo.UsersByIDs(ctx, uploaderIDs)
	if err != nil {
		return nil, err
	}
	d.Attachments = make([]AttachmentDTO, 0, len(attachments))
	for _, a := range attachments {
		var uploader *model.UserDTO
		if a.UploaderID != nil {
			if u, ok := uploaders[*a.UploaderID]; ok {
				uploader = &u
			}
		}
		d.Attachments = append(d.Attachments, AttachmentDTO{
			ID: a.ID, Filename: a.Filename, MimeType: a.MimeType, SizeBytes: a.SizeBytes,
			URL: "/api/v1/files/" + a.FileID + "/download", UploadedBy: uploader, CreatedAt: a.CreatedAt,
		})
	}

	codeLinks, err := s.CodeLinks(ctx, issue.ID)
	if err != nil {
		return nil, err
	}
	d.CodeLinks = codeLinks
	return d, nil
}

func (s *Service) commentRecipients(ctx context.Context, issue *model.Issue) []string {
	recipients := []string{}
	if ids, err := s.repo.WatcherIDs(ctx, issue.ID); err == nil {
		recipients = append(recipients, ids...)
	}
	if issue.AssigneeID != nil {
		recipients = append(recipients, *issue.AssigneeID)
	}
	if issue.ReporterID != nil {
		recipients = append(recipients, *issue.ReporterID)
	}
	return recipients
}

// mentionRecipients resolves the canonical mentions in text to active members
// of the issue's workspace, preserving mention order. Unknown ids and
// non-members are ignored.
func (s *Service) mentionRecipients(ctx context.Context, issue *model.Issue, text string) []string {
	ids := ExtractMentions(text)
	if len(ids) == 0 {
		return nil
	}
	active, err := s.repo.ActiveWorkspaceMemberIDs(ctx, issue.WorkspaceID, ids)
	if err != nil {
		return nil
	}
	return active
}

// notifyMentions enqueues issue_mentioned notifications for every active
// workspace member named in text. Self-mentions are kept so they land in the
// actor's own inbox.
func (s *Service) notifyMentions(ctx context.Context, tx *gorm.DB, issue *model.Issue, text, actorID string) error {
	recipients := s.mentionRecipients(ctx, issue, text)
	if len(recipients) == 0 {
		return nil
	}
	return s.notify(ctx, tx, issue, "issue_mentioned", recipients, actorID, true)
}

// removeIDs returns in without any id present in exclude, preserving order.
func removeIDs(in, exclude []string) []string {
	if len(exclude) == 0 || len(in) == 0 {
		return in
	}
	skip := make(map[string]bool, len(exclude))
	for _, id := range exclude {
		skip[id] = true
	}
	out := make([]string, 0, len(in))
	for _, id := range in {
		if !skip[id] {
			out = append(out, id)
		}
	}
	return out
}

func (s *Service) notify(ctx context.Context, tx *gorm.DB, issue *model.Issue, eventType string, recipients []string, actorID string, includeActor bool) error {
	// Assignment notifications are delivered even to the actor so a self-assign
	// shows up in their inbox; other events exclude the actor to avoid noise.
	if includeActor {
		recipients = uniqueIDs(recipients)
	} else {
		recipients = uniqueRecipients(recipients, actorID)
	}
	if len(recipients) == 0 {
		return nil
	}
	aggregateID := issue.ID
	return s.outbox.Enqueue(ctx, tx, outbox.Event{
		AggregateType: "issue",
		AggregateID:   &aggregateID,
		EventType:     outbox.EventNotificationRequested,
		Payload: map[string]any{
			"type":          eventType,
			"recipient_ids": recipients,
			"actor_id":      actorID,
			"issue_id":      issue.ID,
			"issue_key":     issue.Key,
			"project_id":    issue.ProjectID,
		},
	})
}

// ---------------------------------------------------------------- helpers ----

func commentDTO(c model.IssueComment, users map[string]model.UserDTO) IssueCommentDTO {
	dto := IssueCommentDTO{
		ID: c.ID, IssueID: c.IssueID, Body: c.Body,
		CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt, Edited: c.EditedAt != nil,
	}
	if u, ok := users[c.AuthorID]; ok {
		uu := u
		dto.Author = &uu
	}
	return dto
}

func nilIfEmpty(s string) *string {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	return &s
}

func nilIfEmptyPtr(s *string) *string {
	if s == nil {
		return nil
	}
	return nilIfEmpty(*s)
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func derefOr(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func strPtr(s string) *string { return &s }

func strPtrOrNil(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func strPtrEq(a, b *string) bool {
	return deref(a) == deref(b)
}

func asString(v any) (string, bool) {
	s, ok := v.(string)
	return s, ok
}

func optionalString(v any) *string {
	if v == nil {
		return nil
	}
	s, ok := v.(string)
	if !ok || strings.TrimSpace(s) == "" {
		return nil
	}
	return &s
}

func uniqueRecipients(in []string, exclude string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, id := range in {
		if id == "" || id == exclude || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	return out
}

// uniqueIDs de-duplicates a recipient list without excluding anyone.
func uniqueIDs(in []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, id := range in {
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	return out
}
