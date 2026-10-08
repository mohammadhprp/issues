// Package notification implements in-app and SMTP email notifications: the provider
// abstraction, per-event user preferences, workspace SMTP settings and the outbox
// handlers that turn domain events into notifications and emails.
package notification

import (
	"context"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
)

// Notification event types (P0). The value doubles as the email template name.
const (
	EventIssueAssigned      = "issue_assigned"
	EventIssueMentioned     = "issue_mentioned"
	EventIssueCommented     = "issue_commented"
	EventIssueStatusChanged = "issue_status_changed"
	EventSprintStarted      = "sprint_started"
	EventSprintCompleted    = "sprint_completed"
	EventHighPriorityIssue  = "high_priority_issue"
	EventCodeLinked         = "code_linked"
	EventCodeMerged         = "code_merged"
)

// EventTypes is the ordered P0 list of notification event types. It is the
// canonical source for the preferences endpoint.
var EventTypes = []string{
	EventIssueAssigned,
	EventIssueMentioned,
	EventIssueCommented,
	EventIssueStatusChanged,
	EventSprintStarted,
	EventSprintCompleted,
	EventHighPriorityIssue,
	EventCodeLinked,
	EventCodeMerged,
}

// EmailTemplates is the set of supported email templates.
var EmailTemplates = []string{
	"password_reset",
	"workspace_invite",
	EventIssueAssigned,
	EventIssueMentioned,
	EventIssueCommented,
	EventSprintStarted,
	EventSprintCompleted,
	EventHighPriorityIssue,
	EventCodeLinked,
	EventCodeMerged,
}

// NotificationProvider delivers a notification. Implementations must be safe to
// call asynchronously and must never perform network I/O inside a DB transaction.
type NotificationProvider interface {
	Send(ctx context.Context, n Notification) error
}

// Notification is the provider-neutral payload handed to providers. In-app and
// email providers read the subset of fields they need.
type Notification struct {
	ID          string
	UserID      string
	WorkspaceID *string
	Type        string
	Title       string
	Body        *string
	EntityType  *string
	EntityID    *string
	ActorID     *string

	// Email delivery fields.
	To       string
	Subject  string
	HTML     string
	Text     string
	Template string
	Vars     map[string]any
}

// NotificationDTO is the API representation of a notification.
type NotificationDTO struct {
	ID         string         `json:"id"`
	Type       string         `json:"type"`
	Title      string         `json:"title"`
	Body       *string        `json:"body"`
	EntityType *string        `json:"entity_type"`
	EntityID   *string        `json:"entity_id"`
	Actor      *model.UserDTO `json:"actor"`
	ReadAt     *time.Time     `json:"read_at"`
	CreatedAt  time.Time      `json:"created_at"`
}

// PreferenceDTO is the API representation of a notification preference.
type PreferenceDTO struct {
	EventType string `json:"event_type"`
	InApp     bool   `json:"in_app"`
	Email     bool   `json:"email"`
}

// SMTPView is the redacted SMTP settings returned by the API (never the password).
type SMTPView struct {
	Host       string `json:"host"`
	Port       int    `json:"port"`
	Username   string `json:"username"`
	FromEmail  string `json:"from_email"`
	FromName   string `json:"from_name"`
	ReplyTo    string `json:"reply_to"`
	TLS        string `json:"tls"`
	Configured bool   `json:"configured"`
}

// SMTPInput carries an SMTP settings update. The password is write-only.
type SMTPInput struct {
	Host      string `json:"host"`
	Port      int    `json:"port"`
	Username  string `json:"username"`
	Password  string `json:"password"`
	FromEmail string `json:"from_email"`
	FromName  string `json:"from_name"`
	ReplyTo   string `json:"reply_to"`
	TLS       string `json:"tls"`
}

// IsKnownEvent reports whether eventType is a supported notification event.
func IsKnownEvent(eventType string) bool {
	for _, e := range EventTypes {
		if e == eventType {
			return true
		}
	}
	return false
}

// DefaultPreference returns the effective defaults for an unset preference.
// In-app notifications are on by default; email requires explicit opt-in.
func DefaultPreference(string) (inApp bool, email bool) { return true, false }
