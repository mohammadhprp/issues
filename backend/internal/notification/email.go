package notification

import (
	"fmt"
	"html"
	"strings"

	"github.com/mohammadhprp/issues/internal/platform/apperr"
)

// EmailMessage is a rendered, ready-to-send email.
type EmailMessage struct {
	Subject string
	HTML    string
	Text    string
}

// Render renders a named email template with the supplied variables. Template
// names are the P0 event types plus password_reset and workspace_invite.
func Render(template string, vars map[string]any) (EmailMessage, error) {
	switch template {
	case "password_reset":
		link := str(vars["link"])
		return message("Reset your password",
			"Click the link below to choose a new password. This link expires in 2 hours.",
			link, "Reset password"), nil
	case "workspace_invite":
		link := str(vars["link"])
		role := str(vars["role"])
		if role == "" {
			role = "member"
		}
		subject := "You have been invited to join a workspace"
		if ws := str(vars["workspace"]); ws != "" {
			subject = "You have been invited to join " + ws
		}
		return message(subject,
			fmt.Sprintf("You have been invited to join as %s. Accept the invitation using the link below.", role),
			link, "Accept invitation"), nil
	case EventIssueAssigned:
		return issueMessage("You were assigned %s", vars, "View issue"), nil
	case EventIssueMentioned:
		return issueMessage("You were mentioned in %s", vars, "View issue"), nil
	case EventIssueCommented:
		return issueMessage("New comment on %s", vars, "View issue"), nil
	case EventIssueStatusChanged:
		return issueMessage("Status changed on %s", vars, "View issue"), nil
	case EventHighPriorityIssue:
		return issueMessage("High priority issue: %s", vars, "View issue"), nil
	case EventCodeLinked:
		return codeMessage("%s was linked to %s", vars), nil
	case EventCodeMerged:
		return codeMessage("%s was merged for %s", vars), nil
	case EventSprintStarted:
		name := str(vars["sprint_name"])
		if name == "" {
			name = "A sprint"
		}
		return message(name+" has started",
			"A sprint you are subscribed to has started.", str(vars["link"]), "View sprint"), nil
	case EventSprintCompleted:
		name := str(vars["sprint_name"])
		if name == "" {
			name = "A sprint"
		}
		return message(name+" has completed",
			"A sprint you are subscribed to has completed.", str(vars["link"]), "View sprint"), nil
	default:
		return EmailMessage{}, apperr.Invalid("unknown_email_template", "Unknown email template: "+template)
	}
}

func message(subject, intro, link, cta string) EmailMessage {
	text := intro
	if link != "" {
		text += "\n\n" + cta + ": " + link
	}
	var b strings.Builder
	b.WriteString(`<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.5;color:#111">`)
	b.WriteString("<p>" + html.EscapeString(intro) + "</p>")
	if link != "" {
		b.WriteString(`<p><a href="` + html.EscapeString(link) + `" style="display:inline-block;padding:10px 16px;background:#111;color:#fff;border-radius:6px;text-decoration:none">` + html.EscapeString(cta) + `</a></p>`)
		b.WriteString(`<p style="color:#666;font-size:13px">If the button does not work, copy this URL:<br>` + html.EscapeString(link) + `</p>`)
	}
	b.WriteString("</div>")
	return EmailMessage{Subject: subject, HTML: b.String(), Text: text}
}

func issueMessage(format string, vars map[string]any, cta string) EmailMessage {
	key := str(vars["issue_key"])
	if key == "" {
		key = "an issue"
	}
	subject := fmt.Sprintf(format, key)
	intro := subject
	if title := str(vars["issue_title"]); title != "" {
		intro += ": " + title
	}
	if actor := str(vars["actor"]); actor != "" {
		intro += " (" + actor + ")"
	}
	return message(subject, intro, str(vars["link"]), cta)
}

func codeMessage(format string, vars map[string]any) EmailMessage {
	pr := str(vars["pr_title"])
	if pr == "" {
		pr = "A pull/merge request"
	}
	key := str(vars["issue_key"])
	if key == "" {
		key = "an issue"
	}
	subject := fmt.Sprintf(format, pr, key)
	return message(subject, subject, str(vars["pr_url"]), "View pull request")
}

func str(v any) string {
	switch t := v.(type) {
	case string:
		return t
	case fmt.Stringer:
		return t.String()
	case nil:
		return ""
	default:
		return fmt.Sprint(t)
	}
}
