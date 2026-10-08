package notification

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

// Service implements notification business rules and the outbox handlers.
type Service struct {
	repo   *Repository
	db     *gorm.DB
	cfg    *config.Config
	encKey string
}

// NewService builds the notification service.
func NewService(repo *Repository, db *gorm.DB, cfg *config.Config) *Service {
	key := ""
	if cfg != nil {
		key = cfg.EncryptionKey
	}
	return &Service{repo: repo, db: db, cfg: cfg, encKey: key}
}

// ------------------------------------------------------------------ providers

// InAppProvider persists notifications to the notifications table.
type InAppProvider struct {
	repo *Repository
}

// NewInAppProvider builds the in-app provider.
func NewInAppProvider(repo *Repository) *InAppProvider { return &InAppProvider{repo: repo} }

// Send writes the notification row.
func (p *InAppProvider) Send(ctx context.Context, n Notification) error {
	row := &model.Notification{
		UserID: n.UserID, WorkspaceID: n.WorkspaceID, Type: n.Type, Title: n.Title,
		Body: n.Body, EntityType: n.EntityType, EntityID: n.EntityID, ActorID: n.ActorID,
	}
	if n.ID != "" {
		row.ID = n.ID
	}
	return p.repo.Create(ctx, row)
}

// EmailProvider sends notifications over SMTP using workspace settings or env config.
type EmailProvider struct {
	svc *Service
}

// NewEmailProvider builds the email provider.
func NewEmailProvider(svc *Service) *EmailProvider { return &EmailProvider{svc: svc} }

// Send renders and delivers the email.
func (p *EmailProvider) Send(ctx context.Context, n Notification) error {
	msg := EmailMessage{Subject: n.Subject, HTML: n.HTML, Text: n.Text}
	if msg.Subject == "" && n.Template != "" {
		rendered, err := Render(n.Template, n.Vars)
		if err != nil {
			return err
		}
		msg = rendered
	}
	cfg, err := p.svc.smtpConfig(ctx, deref(n.WorkspaceID))
	if err != nil {
		return err
	}
	return SendMail(cfg, n.To, msg.Subject, msg.HTML, msg.Text)
}

// -------------------------------------------------------------------- service

// List returns notifications for a user with cursor pagination, optionally scoped to one workspace.
func (s *Service) List(ctx context.Context, userID, workspaceID string, unread bool, limit int, cursorRaw string) ([]NotificationDTO, *string, error) {
	limit = ClampLimit(limit, 30, 100)
	after, err := decodeCursor(cursorRaw)
	if err != nil {
		return nil, nil, err
	}
	rows, err := s.repo.List(ctx, userID, workspaceID, unread, limit, after)
	if err != nil {
		return nil, nil, err
	}
	var next *string
	if len(rows) > limit {
		rows = rows[:limit]
		last := rows[len(rows)-1]
		nk := encodeCursor(pageKey{CreatedAt: last.CreatedAt, ID: last.ID})
		next = &nk
	}
	actorIDs := make([]string, 0, len(rows))
	for i := range rows {
		if rows[i].ActorID != nil {
			actorIDs = append(actorIDs, *rows[i].ActorID)
		}
	}
	users, err := s.repo.UsersByIDs(ctx, actorIDs)
	if err != nil {
		return nil, nil, err
	}
	out := make([]NotificationDTO, 0, len(rows))
	for i := range rows {
		r := rows[i]
		dto := NotificationDTO{
			ID: r.ID, Type: r.Type, Title: r.Title, Body: r.Body,
			EntityType: r.EntityType, EntityID: r.EntityID, ReadAt: r.ReadAt, CreatedAt: r.CreatedAt,
		}
		if r.ActorID != nil {
			if u, ok := users[*r.ActorID]; ok {
				uu := u
				dto.Actor = &uu
			}
		}
		out = append(out, dto)
	}
	return out, next, nil
}

// MarkRead marks a single notification read.
func (s *Service) MarkRead(ctx context.Context, userID, id string) error {
	return s.repo.MarkRead(ctx, userID, id)
}

// MarkAllRead marks every unread notification read.
func (s *Service) MarkAllRead(ctx context.Context, userID string) (int64, error) {
	return s.repo.MarkAllRead(ctx, userID)
}

// Preferences returns every known event type with the user's effective settings.
func (s *Service) Preferences(ctx context.Context, userID string) ([]PreferenceDTO, error) {
	stored, err := s.repo.Preferences(ctx, userID)
	if err != nil {
		return nil, err
	}
	byType := make(map[string]model.NotificationPreference, len(stored))
	for _, p := range stored {
		byType[p.EventType] = p
	}
	out := make([]PreferenceDTO, 0, len(EventTypes))
	for _, et := range EventTypes {
		inApp, email := DefaultPreference(et)
		if p, ok := byType[et]; ok {
			inApp, email = p.InApp, p.Email
		}
		out = append(out, PreferenceDTO{EventType: et, InApp: inApp, Email: email})
	}
	return out, nil
}

// UpdatePreference applies a partial update to one event type's preference.
func (s *Service) UpdatePreference(ctx context.Context, userID, eventType string, inApp, email *bool) (*PreferenceDTO, error) {
	eventType = strings.TrimSpace(eventType)
	if eventType == "" {
		return nil, apperr.Invalid("invalid_event_type", "event_type is required")
	}
	if !IsKnownEvent(eventType) {
		return nil, apperr.Invalid("invalid_event_type", "Unknown event type: "+eventType)
	}
	row := &model.NotificationPreference{UserID: userID, EventType: eventType}
	stored, err := s.repo.Preference(ctx, userID, eventType)
	if err != nil {
		return nil, err
	}
	row.InApp, row.Email = ResolvePreferenceValues(eventType, stored, inApp, email)
	if err := s.repo.UpsertPreference(ctx, row); err != nil {
		return nil, err
	}
	return &PreferenceDTO{EventType: eventType, InApp: row.InApp, Email: row.Email}, nil
}

// ----------------------------------------------------------------------- smtp

// GetSMTP returns the effective (redacted) SMTP settings for a workspace.
func (s *Service) GetSMTP(ctx context.Context, workspaceID string) (*SMTPView, error) {
	raw, err := s.repo.SMTPConfigRaw(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	cfg, err := ParseSMTPConfig(raw, s.encKey)
	if err != nil {
		return nil, err
	}
	if !cfg.Configured() {
		if env := SMTPFromEnv(s.cfg); env.Configured() {
			cfg = env
		}
	}
	return &SMTPView{
		Host: cfg.Host, Port: cfg.Port, Username: cfg.Username,
		FromEmail: cfg.FromEmail, FromName: cfg.FromName, ReplyTo: cfg.ReplyTo,
		TLS: cfg.TLS, Configured: cfg.Configured(),
	}, nil
}

// UpdateSMTP stores SMTP settings, encrypting the password at rest.
func (s *Service) UpdateSMTP(ctx context.Context, workspaceID string, in SMTPInput) error {
	in.Host = strings.TrimSpace(in.Host)
	in.FromEmail = strings.TrimSpace(in.FromEmail)
	if in.Host == "" || in.FromEmail == "" {
		return apperr.Invalid("invalid_smtp", "host and from_email are required")
	}
	port := in.Port
	if port == 0 {
		port = 587
	}
	st := SMTPStored{
		Host: in.Host, Port: port, Username: in.Username,
		FromEmail: in.FromEmail, FromName: in.FromName, ReplyTo: in.ReplyTo,
		TLS: NormalizeTLS(in.TLS, port, in.Username != ""),
	}
	if in.Password != "" {
		if s.encKey == "" {
			return apperr.Invalid("encryption_not_configured", "ENCRYPTION_KEY is not configured; cannot store the SMTP password")
		}
		enc, err := crypto.Encrypt(s.encKey, in.Password)
		if err != nil {
			return err
		}
		st.PasswordEnc = string(enc)
	} else if raw, err := s.repo.SMTPConfigRaw(ctx, workspaceID); err == nil {
		var prev SMTPStored
		if json.Unmarshal(raw, &prev) == nil {
			st.PasswordEnc = prev.PasswordEnc
		}
	}
	b, err := json.Marshal(st)
	if err != nil {
		return err
	}
	return s.repo.UpsertSMTPConfig(ctx, workspaceID, datatypes.JSON(b))
}

// SendTestEmail sends a test message using the workspace's effective SMTP settings.
func (s *Service) SendTestEmail(ctx context.Context, workspaceID, to string) error {
	if strings.TrimSpace(to) == "" {
		return apperr.Invalid("invalid_recipient", "to is required")
	}
	cfg, err := s.smtpConfig(ctx, workspaceID)
	if err != nil {
		return err
	}
	if !cfg.Configured() {
		return apperr.Invalid("smtp_not_configured", "SMTP is not configured")
	}
	return SendMail(cfg, to, "Issues SMTP test",
		"<p>This is a test email from Issues. Your SMTP settings are working.</p>",
		"This is a test email from Issues. Your SMTP settings are working.")
}

// smtpConfig resolves workspace SMTP settings, falling back to environment config.
func (s *Service) smtpConfig(ctx context.Context, workspaceID string) (*SMTPConfig, error) {
	if workspaceID != "" {
		raw, err := s.repo.SMTPConfigRaw(ctx, workspaceID)
		if err != nil {
			return nil, err
		}
		cfg, err := ParseSMTPConfig(raw, s.encKey)
		if err != nil {
			return nil, err
		}
		if cfg.Configured() {
			return cfg, nil
		}
	}
	return SMTPFromEnv(s.cfg), nil
}

// ------------------------------------------------------------- outbox handlers

// RegisterOutboxHandlers wires the notification and email outbox handlers.
func (s *Service) RegisterOutboxHandlers(w *outbox.Worker) {
	if w == nil {
		return
	}
	w.Handle(outbox.EventNotificationRequested, s.handleNotificationRequested)
	w.Handle(outbox.EventEmailRequested, s.handleEmailRequested)
}

func (s *Service) handleNotificationRequested(ctx context.Context, payload map[string]any) error {
	eventType := str(payload["type"])
	if eventType == "" || !IsKnownEvent(eventType) {
		return nil
	}
	recipients := StrSlice(payload["recipient_ids"])
	if len(recipients) == 0 {
		return nil
	}
	actorID := str(payload["actor_id"])
	issueID := str(payload["issue_id"])

	var issue *model.Issue
	if issueID != "" {
		if i, err := s.repo.IssueByID(ctx, issueID); err == nil {
			issue = i
		}
	}
	users, err := s.repo.UsersByIDs(ctx, recipients)
	if err != nil {
		return err
	}
	actorName := ""
	if actorID != "" {
		if u, ok := users[actorID]; ok {
			actorName = u.Name
		}
	}
	var wsID *string
	if issue != nil {
		wsID = &issue.WorkspaceID
	}

	for _, uid := range recipients {
		inApp, email, err := s.resolvePreference(ctx, uid, eventType)
		if err != nil {
			return err
		}
		if !inApp && !email {
			continue
		}
		u := users[uid]
		title, body := NotificationContent(eventType, issue)

		var entityType, entityID *string
		if issue != nil {
			et := "issue"
			entityType = &et
			entityID = &issue.ID
		}

		notificationID := ""
		if inApp {
			row := &model.Notification{
				UserID: uid, WorkspaceID: wsID, Type: eventType, Title: title, Body: body,
				EntityType: entityType, EntityID: entityID,
			}
			if actorID != "" {
				row.ActorID = &actorID
			}
			if err := s.repo.Create(ctx, row); err != nil {
				return err
			}
			notificationID = row.ID
		}

		if email && u.Email != "" {
			vars := map[string]any{"name": u.Name, "actor": actorName}
			if issue != nil {
				vars["issue_key"] = issue.Key
				vars["issue_title"] = issue.Title
				vars["link"] = s.issueURL(issue)
			}
			ev := outbox.Event{
				AggregateType: "notification",
				EventType:     outbox.EventEmailRequested,
				Payload: map[string]any{
					"to": u.Email, "template": eventType, "vars": vars, "user_id": uid,
				},
			}
			if notificationID != "" {
				ev.AggregateID = &notificationID
				ev.Payload["notification_id"] = notificationID
			}
			if wsID != nil {
				ev.Payload["workspace_id"] = *wsID
			}
			if err := outbox.EnqueueTx(ctx, s.db, ev); err != nil {
				return err
			}
		}
	}
	return nil
}

func (s *Service) handleEmailRequested(ctx context.Context, payload map[string]any) error {
	to := str(payload["to"])
	template := str(payload["template"])
	if to == "" || template == "" {
		return nil
	}
	vars, _ := payload["vars"].(map[string]any)
	workspaceID := str(payload["workspace_id"])
	notificationID := str(payload["notification_id"])

	msg, err := Render(template, vars)
	if err != nil {
		s.recordDelivery(ctx, notificationID, "failed", err.Error())
		return err
	}
	cfg, err := s.smtpConfig(ctx, workspaceID)
	if err != nil {
		s.recordDelivery(ctx, notificationID, "failed", err.Error())
		return err
	}
	if !cfg.Configured() {
		e := apperr.Invalid("smtp_not_configured", "SMTP is not configured")
		s.recordDelivery(ctx, notificationID, "failed", e.Error())
		return e
	}
	if err := SendMail(cfg, to, msg.Subject, msg.HTML, msg.Text); err != nil {
		s.recordDelivery(ctx, notificationID, "failed", err.Error())
		return err
	}
	s.recordDelivery(ctx, notificationID, "sent", "")
	return nil
}

func (s *Service) resolvePreference(ctx context.Context, userID, eventType string) (bool, bool, error) {
	p, err := s.repo.Preference(ctx, userID, eventType)
	if err != nil {
		return false, false, err
	}
	inApp, email := ResolvePreferenceValues(eventType, p, nil, nil)
	return inApp, email, nil
}

// ResolvePreferenceValues merges a stored preference (which may be nil) with the
// default for the event type and any request overrides.
func ResolvePreferenceValues(eventType string, stored *model.NotificationPreference, inApp, email *bool) (bool, bool) {
	var ia, em bool
	if stored != nil {
		ia, em = stored.InApp, stored.Email
	} else {
		ia, em = DefaultPreference(eventType)
	}
	if inApp != nil {
		ia = *inApp
	}
	if email != nil {
		em = *email
	}
	return ia, em
}

func (s *Service) recordDelivery(ctx context.Context, notificationID, status, errMsg string) {
	if notificationID == "" {
		return
	}
	d := &model.NotificationDelivery{NotificationID: notificationID, Provider: "email", Status: status}
	if errMsg != "" {
		d.Error = &errMsg
	}
	if status == "sent" {
		now := time.Now().UTC()
		d.SentAt = &now
	}
	_ = s.repo.CreateDelivery(ctx, d)
}

func (s *Service) issueURL(issue *model.Issue) string {
	if s.cfg == nil {
		return ""
	}
	return strings.TrimRight(s.cfg.AppURL, "/") + "/issues/" + issue.Key
}

// --------------------------------------------------------------------- helpers

// NotificationContent renders the in-app title and optional body for an event.
func NotificationContent(eventType string, issue *model.Issue) (string, *string) {
	key := "an issue"
	if issue != nil {
		key = issue.Key
	}
	var title string
	switch eventType {
	case EventIssueAssigned:
		title = "You were assigned " + key
	case EventIssueMentioned:
		title = "You were mentioned in " + key
	case EventIssueCommented:
		title = "New comment on " + key
	case EventIssueStatusChanged:
		title = "Status changed on " + key
	case EventHighPriorityIssue:
		title = "High priority issue created: " + key
	case EventCodeLinked:
		title = "A pull request was linked to " + key
	case EventCodeMerged:
		title = "A pull request was merged for " + key
	case EventSprintStarted:
		title = "A sprint has started"
	case EventSprintCompleted:
		title = "A sprint has completed"
	default:
		title = "New notification"
	}
	if issue != nil {
		return title, &issue.Title
	}
	return title, nil
}

// StrSlice coerces a decoded JSON value into a slice of non-empty strings.
func StrSlice(v any) []string {
	raw, ok := v.([]any)
	if !ok {
		if ss, ok := v.([]string); ok {
			return ss
		}
		return nil
	}
	out := make([]string, 0, len(raw))
	for _, item := range raw {
		if s, ok := item.(string); ok && s != "" {
			out = append(out, s)
		}
	}
	return out
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// ClampLimit bounds v to (0, max], falling back to def when v is non-positive.
func ClampLimit(v, def, max int) int {
	if v <= 0 {
		return def
	}
	if v > max {
		return max
	}
	return v
}
