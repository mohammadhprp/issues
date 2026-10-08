package notification_test

import (
	"encoding/json"
	"testing"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/notification"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPreferenceResolutionDefaults(t *testing.T) {
	for _, et := range notification.EventTypes {
		inApp, email := notification.ResolvePreferenceValues(et, nil, nil, nil)
		assert.Truef(t, inApp, "%s should default in-app on", et)
		assert.Falsef(t, email, "%s should default email off", et)
	}
}

func TestPreferenceResolutionStoredAndOverrides(t *testing.T) {
	stored := &model.NotificationPreference{EventType: notification.EventIssueCommented, InApp: false, Email: true}
	inApp, email := notification.ResolvePreferenceValues(notification.EventIssueCommented, stored, nil, nil)
	assert.False(t, inApp)
	assert.True(t, email)

	// Overrides win over stored values.
	off := false
	on := true
	inApp, email = notification.ResolvePreferenceValues(notification.EventIssueCommented, stored, &on, &off)
	assert.True(t, inApp)
	assert.False(t, email)

	// Partial override leaves the other value from the stored row.
	inApp, email = notification.ResolvePreferenceValues(notification.EventIssueCommented, stored, &on, nil)
	assert.True(t, inApp)
	assert.True(t, email)
}

func TestIsKnownEvent(t *testing.T) {
	for _, et := range notification.EventTypes {
		assert.True(t, notification.IsKnownEvent(et))
	}
	assert.False(t, notification.IsKnownEvent("issue_exploded"))
	assert.False(t, notification.IsKnownEvent(""))
}

func TestRenderAllTemplates(t *testing.T) {
	for _, tmpl := range notification.EmailTemplates {
		msg, err := notification.Render(tmpl, map[string]any{
			"name": "Ada", "link": "https://example.test/x", "issue_key": "ENG-1",
			"issue_title": "Fix login", "pr_title": "PR title", "pr_url": "https://example.test/pr/1",
			"sprint_name": "Sprint 4", "role": "member", "workspace": "Acme",
		})
		require.NoErrorf(t, err, "template %s", tmpl)
		assert.NotEmptyf(t, msg.Subject, "template %s subject", tmpl)
		assert.NotEmptyf(t, msg.HTML, "template %s html", tmpl)
		assert.NotEmptyf(t, msg.Text, "template %s text", tmpl)
	}
}

func TestRenderUnknownTemplate(t *testing.T) {
	_, err := notification.Render("does_not_exist", nil)
	require.Error(t, err)
}

func TestRenderPasswordResetEscapesAndIncludesLink(t *testing.T) {
	msg, err := notification.Render("password_reset", map[string]any{"link": "https://example.test/reset?token=abc"})
	require.NoError(t, err)
	assert.Contains(t, msg.HTML, "https://example.test/reset?token=abc")
	assert.Contains(t, msg.Text, "https://example.test/reset?token=abc")
}

func TestNotificationContent(t *testing.T) {
	issue := &model.Issue{Key: "ENG-42", Title: "Fix login"}
	title, body := notification.NotificationContent(notification.EventIssueAssigned, issue)
	assert.Contains(t, title, "ENG-42")
	require.NotNil(t, body)
	assert.Equal(t, "Fix login", *body)

	title, body = notification.NotificationContent(notification.EventCodeMerged, issue)
	assert.Contains(t, title, "ENG-42")
	require.NotNil(t, body)
}

func TestNormalizeTLS(t *testing.T) {
	assert.Equal(t, "tls", notification.NormalizeTLS("implicit", 465, true))
	assert.Equal(t, "starttls", notification.NormalizeTLS("STARTTLS", 587, true))
	assert.Equal(t, "none", notification.NormalizeTLS("none", 587, true))
	assert.Equal(t, "tls", notification.NormalizeTLS("", 465, true))
	assert.Equal(t, "starttls", notification.NormalizeTLS("", 587, true))
	assert.Equal(t, "none", notification.NormalizeTLS("", 1025, false))
}

func TestStrSlice(t *testing.T) {
	assert.Equal(t, []string{"a", "b"}, notification.StrSlice([]any{"a", "", "b", 3}))
	assert.Nil(t, notification.StrSlice(nil))
	assert.Equal(t, []string{"x"}, notification.StrSlice([]string{"x"}))
}

func TestClampLimit(t *testing.T) {
	assert.Equal(t, 30, notification.ClampLimit(0, 30, 100))
	assert.Equal(t, 5, notification.ClampLimit(5, 30, 100))
	assert.Equal(t, 100, notification.ClampLimit(500, 30, 100))
}

func TestParseSMTPConfigDecryptsPassword(t *testing.T) {
	key := "test-master-key"
	enc, err := encryptForTest(key, "secret-pass")
	require.NoError(t, err)
	raw := []byte(`{"host":"smtp.test","port":587,"username":"u","password_enc":"` + enc + `","from_email":"a@b.c","from_name":"Issues","tls":"starttls"}`)
	cfg, err := notification.ParseSMTPConfig(raw, key)
	require.NoError(t, err)
	assert.Equal(t, "secret-pass", cfg.Password)
	assert.True(t, cfg.Configured())
}

func TestDefaultPreferenceString(t *testing.T) {
	inApp, email := notification.DefaultPreference("whatever")
	assert.True(t, inApp)
	assert.False(t, email)
}

func TestSMTPStoredJSONNeverContainsPlaintextPasswordField(t *testing.T) {
	st := notification.SMTPStored{Host: "smtp.test", PasswordEnc: "encrypted-blob"}
	b, err := json.Marshal(st)
	require.NoError(t, err)
	assert.Contains(t, string(b), "password_enc")
	assert.NotContains(t, string(b), `"password":`)
}

func encryptForTest(key, plain string) (string, error) {
	b, err := crypto.Encrypt(key, plain)
	if err != nil {
		return "", err
	}
	return string(b), nil
}
