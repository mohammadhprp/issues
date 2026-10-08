// Package activity records structured mutation events for the activity timeline and
// the internal outbox. Recording happens inside the caller's transaction.
package activity

import (
	"context"
	"encoding/json"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

// Event types emitted by the platform. The frontend renders localized templates from
// the structured fields; the backend never stores a preformatted sentence.
const (
	EventIssueCreated       = "issue.created"
	EventIssueUpdated       = "issue.updated"
	EventIssueDeleted       = "issue.deleted"
	EventIssueFieldChanged  = "issue.field_changed"
	EventIssueStatusChanged = "issue.status_changed"
	EventIssueMovedBacklog  = "issue.moved_to_backlog"
	EventCommentAdded       = "issue.comment_added"
	EventCommentEdited      = "issue.comment_edited"
	EventCommentDeleted     = "issue.comment_deleted"
	EventLinkAdded          = "issue.link_added"
	EventLinkRemoved        = "issue.link_removed"
	EventAttachmentAdded    = "issue.attachment_added"
	EventCodeLinked         = "issue.code_linked"
	EventCodeStateChanged   = "issue.code_state_changed"

	EventSprintCreated   = "sprint.created"
	EventSprintStarted   = "sprint.started"
	EventSprintCompleted = "sprint.completed"
	EventSprintUpdated   = "sprint.updated"

	EventWikiPageCreated = "wiki.page_created"
	EventWikiPageUpdated = "wiki.page_updated"
	EventWikiPageDeleted = "wiki.page_deleted"

	EventProjectCreated = "project.created"
	EventProjectUpdated = "project.updated"

	EventMemberAdded   = "member.added"
	EventMemberRemoved = "member.removed"
	EventMemberRole    = "member.role_changed"
)

// ValidEventTypes is the allow-list of activity event types.
var ValidEventTypes = map[string]bool{
	EventIssueCreated: true, EventIssueUpdated: true, EventIssueDeleted: true,
	EventIssueFieldChanged: true, EventIssueStatusChanged: true, EventIssueMovedBacklog: true,
	EventCommentAdded: true, EventCommentEdited: true, EventCommentDeleted: true,
	EventLinkAdded: true, EventLinkRemoved: true, EventAttachmentAdded: true,
	EventCodeLinked: true, EventCodeStateChanged: true,
	EventSprintCreated: true, EventSprintStarted: true, EventSprintCompleted: true, EventSprintUpdated: true,
	EventWikiPageCreated: true, EventWikiPageUpdated: true, EventWikiPageDeleted: true,
	EventProjectCreated: true, EventProjectUpdated: true,
	EventMemberAdded: true, EventMemberRemoved: true, EventMemberRole: true,
}

// Event is a single structured activity entry.
type Event struct {
	WorkspaceID string
	ProjectID   *string
	IssueID     *string
	ActorID     *string
	EventType   string
	Field       *string
	OldValue    *string
	NewValue    *string
	Metadata    map[string]any
}

// Recorder writes activity events.
type Recorder struct{}

// NewRecorder returns a recorder.
func NewRecorder() *Recorder { return &Recorder{} }

// Record writes the event using the supplied GORM handle (pool or transaction).
func (r *Recorder) Record(ctx context.Context, tx *gorm.DB, ev Event) error {
	meta := datatypes.JSON([]byte("{}"))
	if ev.Metadata != nil {
		if b, err := json.Marshal(ev.Metadata); err == nil {
			meta = datatypes.JSON(b)
		}
	}
	row := model.ActivityEvent{
		WorkspaceID: ev.WorkspaceID,
		ProjectID:   ev.ProjectID,
		IssueID:     ev.IssueID,
		ActorID:     ev.ActorID,
		EventType:   ev.EventType,
		Field:       ev.Field,
		OldValue:    ev.OldValue,
		NewValue:    ev.NewValue,
		Metadata:    meta,
	}
	return tx.WithContext(ctx).Create(&row).Error
}

// RecordTx is a convenience wrapper for one-off recording outside a service.
func RecordTx(ctx context.Context, tx *gorm.DB, ev Event) error {
	return NewRecorder().Record(ctx, tx, ev)
}

// Entry is an activity event joined with its actor, for API responses.
type Entry struct {
	ID          string         `json:"id"`
	EventType   string         `json:"event_type"`
	Field       *string        `json:"field"`
	OldValue    *string        `json:"old_value"`
	NewValue    *string        `json:"new_value"`
	Metadata    map[string]any `json:"metadata"`
	ActorID     *string        `json:"actor_id"`
	ActorName   *string        `json:"actor_name"`
	ActorAvatar *string        `json:"actor_avatar"`
	IssueID     *string        `json:"issue_id"`
	CreatedAt   time.Time      `json:"created_at"`
}

type entryRow struct {
	ID          string
	EventType   string
	Field       *string
	OldValue    *string
	NewValue    *string
	Metadata    datatypes.JSON
	ActorID     *string
	ActorName   *string
	ActorAvatar *string
	IssueID     *string
	CreatedAt   time.Time
}

// ListForIssue returns the most recent activity entries for an issue.
func ListForIssue(ctx context.Context, db *gorm.DB, issueID string, limit int) ([]Entry, error) {
	return list(ctx, db, "a.issue_id = ?", issueID, limit)
}

// ListForProject returns the most recent activity entries for a project.
func ListForProject(ctx context.Context, db *gorm.DB, projectID string, limit int) ([]Entry, error) {
	return list(ctx, db, "a.project_id = ?", projectID, limit)
}

func list(ctx context.Context, db *gorm.DB, where string, arg any, limit int) ([]Entry, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	var rows []entryRow
	err := db.WithContext(ctx).Raw(`
		SELECT a.id, a.event_type, a.field, a.old_value, a.new_value, a.metadata,
		       a.actor_id, u.name AS actor_name, u.avatar_url AS actor_avatar,
		       a.issue_id, a.created_at
		  FROM activity_events a
		  LEFT JOIN users u ON u.id = a.actor_id
		 WHERE `+where+`
		 ORDER BY a.created_at DESC
		 LIMIT ?`, arg, limit).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]Entry, 0, len(rows))
	for _, r := range rows {
		e := Entry{
			ID:          r.ID,
			EventType:   r.EventType,
			Field:       r.Field,
			OldValue:    r.OldValue,
			NewValue:    r.NewValue,
			ActorID:     r.ActorID,
			ActorName:   r.ActorName,
			ActorAvatar: r.ActorAvatar,
			IssueID:     r.IssueID,
			CreatedAt:   r.CreatedAt,
			Metadata:    map[string]any{},
		}
		if len(r.Metadata) > 0 {
			_ = json.Unmarshal(r.Metadata, &e.Metadata)
		}
		out = append(out, e)
	}
	return out, nil
}
