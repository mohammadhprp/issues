package integration_test

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"sync"
	"testing"

	"github.com/mohammadhprp/issues/internal/integration"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm/schema"
)

func TestVerifyGitHubSignature(t *testing.T) {
	secret := "s3cr3t"
	body := []byte(`{"hello":"world"}`)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	sig := "sha256=" + hex.EncodeToString(mac.Sum(nil))

	assert.True(t, integration.VerifyGitHubSignature(secret, body, sig))
	assert.False(t, integration.VerifyGitHubSignature("wrong", body, sig))
	assert.False(t, integration.VerifyGitHubSignature(secret, []byte("tampered"), sig))
	assert.False(t, integration.VerifyGitHubSignature(secret, body, "sha1=deadbeef"))
	assert.False(t, integration.VerifyGitHubSignature(secret, body, "sha256=not-hex"))
	assert.False(t, integration.VerifyGitHubSignature("", body, sig))
	assert.False(t, integration.VerifyGitHubSignature(secret, body, ""))
}

func TestVerifyGitLabToken(t *testing.T) {
	assert.True(t, integration.VerifyGitLabToken("tok", "tok"))
	assert.False(t, integration.VerifyGitLabToken("tok", "nope"))
	assert.False(t, integration.VerifyGitLabToken("", "x"))
	assert.False(t, integration.VerifyGitLabToken("x", ""))
	assert.False(t, integration.VerifyGitLabToken("", ""))
}

func TestExtractIssueKeys(t *testing.T) {
	got := integration.ExtractIssueKeys("ENG-123 add billing", "also eng-45 and ENG-123", "feature/ENG-7-work")
	assert.Equal(t, []string{"ENG-123", "ENG-45", "ENG-7"}, got)

	assert.Nil(t, integration.ExtractIssueKeys("no keys here", "v1.2.3", "main"))
	assert.Equal(t, []string{"AB-1"}, integration.ExtractIssueKeys("ab-1"))
}

func TestExtractIssueKeysFromPR(t *testing.T) {
	keys := integration.ExtractIssueKeysFromPR("Fix ENG-1", "relates to ENG-2", "ENG-1-branch")
	assert.Equal(t, []string{"ENG-1", "ENG-2"}, keys)
}

func TestNormalizeCodeState(t *testing.T) {
	cases := []struct {
		raw    string
		draft  bool
		merged bool
		want   string
	}{
		{"open", false, false, "open"},
		{"opened", false, false, "open"},
		{"open", true, false, "draft"},
		{"opened", true, false, "draft"},
		{"closed", false, true, "merged"},
		{"merged", false, true, "merged"},
		{"closed", false, false, "closed"},
		{"locked", false, false, "open"},
		{"OPEN", false, false, "open"},
	}
	for _, c := range cases {
		assert.Equalf(t, c.want, integration.NormalizeCodeState(c.raw, c.draft, c.merged), "raw=%s draft=%v merged=%v", c.raw, c.draft, c.merged)
	}
}

func TestNormalizeKind(t *testing.T) {
	assert.Equal(t, "pull_request", integration.NormalizeKind("github"))
	assert.Equal(t, "merge_request", integration.NormalizeKind("gitlab"))
	assert.Equal(t, "merge_request", integration.NormalizeKind("GitLab"))
}

func TestDefaultStatusMapping(t *testing.T) {
	draft, ok := integration.DefaultStatusCategory("draft")
	require.True(t, ok)
	assert.Equal(t, "review", draft)

	open, ok := integration.DefaultStatusCategory("open")
	require.True(t, ok)
	assert.Equal(t, "review", open)

	merged, ok := integration.DefaultStatusCategory("merged")
	require.True(t, ok)
	assert.Equal(t, "done", merged)

	_, ok = integration.DefaultStatusCategory("closed")
	assert.False(t, ok, "closed-unmerged must leave the issue unchanged")
}

func TestParseGitHubWebhook(t *testing.T) {
	body := []byte(`{
	  "action": "opened",
	  "number": 42,
	  "pull_request": {
	    "id": 123456, "number": 42,
	    "title": "ENG-123 add billing retry",
	    "body": "Closes eng-45",
	    "state": "open", "draft": false, "merged": false,
	    "html_url": "https://github.com/acme/repo/pull/42",
	    "created_at": "2024-01-02T03:04:05Z",
	    "updated_at": "2024-01-02T04:05:06Z",
	    "user": {"login": "octocat", "avatar_url": "https://x/a.png"},
	    "head": {"ref": "feature/ENG-7-work"},
	    "base": {"ref": "main"}
	  },
	  "repository": {
	    "id": 999, "full_name": "acme/repo",
	    "html_url": "https://github.com/acme/repo", "default_branch": "main"
	  }
	}`)
	items, err := integration.ParseGitHubWebhook("pull_request", body)
	require.NoError(t, err)
	require.Len(t, items, 1)
	it := items[0]
	assert.Equal(t, "github", it.Provider)
	assert.Equal(t, "pull_request", it.Kind)
	assert.Equal(t, "open", it.State)
	assert.Equal(t, "123456", it.ExternalID)
	assert.Equal(t, "999", it.RepoExternalID)
	assert.Equal(t, 42, it.Number)
	assert.Equal(t, "ENG-123 add billing retry", it.Title)
	assert.Equal(t, "feature/ENG-7-work", it.SourceBranch)
	assert.Equal(t, "octocat", it.AuthorName)
	require.NotNil(t, it.OpenedAt)
	assert.Equal(t, []string{"ENG-123", "ENG-45", "ENG-7"},
		integration.ExtractIssueKeysFromPR(it.Title, it.Body, it.SourceBranch))

	// Non pull_request events are ignored.
	items, err = integration.ParseGitHubWebhook("push", body)
	require.NoError(t, err)
	assert.Empty(t, items)
}

func TestParseGitLabWebhook(t *testing.T) {
	body := []byte(`{
	  "object_kind": "merge_request",
	  "user": {"name": "Jane", "username": "jane", "avatar_url": "https://x/j.png"},
	  "project": {
	    "id": 555, "path_with_namespace": "acme/repo",
	    "web_url": "https://gitlab.com/acme/repo", "default_branch": "main"
	  },
	  "object_attributes": {
	    "id": 777, "iid": 9,
	    "title": "Draft: ENG-9 thing", "description": "work",
	    "state": "opened", "action": "open",
	    "source_branch": "eng-9", "target_branch": "main",
	    "url": "https://gitlab.com/acme/repo/-/merge_requests/9",
	    "draft": true, "work_in_progress": false,
	    "created_at": "2024-01-02 03:04:05 UTC",
	    "updated_at": "2024-01-02 04:05:06 UTC",
	    "merged_at": null, "closed_at": null
	  }
	}`)
	items, err := integration.ParseGitLabWebhook("merge_request", body)
	require.NoError(t, err)
	require.Len(t, items, 1)
	it := items[0]
	assert.Equal(t, "gitlab", it.Provider)
	assert.Equal(t, "merge_request", it.Kind)
	assert.Equal(t, "draft", it.State)
	assert.Equal(t, "777", it.ExternalID)
	assert.Equal(t, "555", it.RepoExternalID)
	assert.Equal(t, 9, it.Number)
	assert.Equal(t, "eng-9", it.SourceBranch)
	assert.Equal(t, "Jane", it.AuthorName)
	require.NotNil(t, it.OpenedAt)

	merged := []byte(`{
	  "object_kind": "merge_request",
	  "project": {"id": 555, "path_with_namespace": "acme/repo"},
	  "object_attributes": {
	    "id": 777, "iid": 9, "title": "ENG-9 thing", "state": "merged",
	    "action": "merge", "source_branch": "eng-9",
	    "merged_at": "2024-01-03 03:04:05 UTC", "draft": false
	  }
	}`)
	items, err = integration.ParseGitLabWebhook("merge_request", merged)
	require.NoError(t, err)
	require.Len(t, items, 1)
	assert.Equal(t, "merged", items[0].State)
	require.NotNil(t, items[0].MergedAt)
}

func TestParseFlexibleTime(t *testing.T) {
	require.NotNil(t, integration.ParseFlexibleTime("2024-01-02T03:04:05Z"))
	require.NotNil(t, integration.ParseFlexibleTime("2024-01-02 03:04:05 UTC"))
	assert.Nil(t, integration.ParseFlexibleTime(""))
	assert.Nil(t, integration.ParseFlexibleTime("not a time"))
}

func TestIntegrationModelsParse(t *testing.T) {
	cache := &sync.Map{}
	models := []any{
		&model.CodeIntegration{}, &model.ExternalRepository{}, &model.ExternalCodeItem{},
		&model.IssueCodeLink{}, &model.ExternalCodeEvent{}, &model.WebhookDelivery{},
		&model.IntegrationStatusMapping{},
	}
	for _, m := range models {
		_, err := schema.Parse(m, cache, schema.NamingStrategy{})
		require.NoErrorf(t, err, "parse %T", m)
	}
}
