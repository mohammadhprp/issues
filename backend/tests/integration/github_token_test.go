package integration_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/mohammadhprp/issues/internal/integration/github"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestTokenClientViewerSendsBearerToken(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "/user", r.URL.Path)
		assert.Equal(t, "Bearer ghp_test", r.Header.Get("Authorization"))
		_ = json.NewEncoder(w).Encode(map[string]any{"login": "octocat"})
	}))
	defer srv.Close()

	login, err := github.NewTokenClient(" ghp_test ", srv.URL).Viewer(context.Background())
	require.NoError(t, err)
	assert.Equal(t, "octocat", login)
}

func TestTokenClientRejectsBadToken(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"message":"Bad credentials"}`))
	}))
	defer srv.Close()

	_, err := github.NewTokenClient("nope", srv.URL).Viewer(context.Background())
	require.Error(t, err)
	appErr, ok := apperr.As(err)
	require.True(t, ok)
	assert.Equal(t, "github_token_invalid", appErr.Code)
}

func TestTokenClientListRepositoriesPaginates(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n, offset := 100, 0
		if r.URL.Query().Get("page") == "2" {
			n, offset = 3, 100
		}
		var batch []map[string]any
		for i := 0; i < n; i++ {
			id := offset + i + 1
			batch = append(batch, map[string]any{
				"id": id, "full_name": fmt.Sprintf("acme/repo-%d", id),
				"html_url": "https://github.com/x", "default_branch": "main",
			})
		}
		_ = json.NewEncoder(w).Encode(batch)
	}))
	defer srv.Close()

	repos, err := github.NewTokenClient("tok", srv.URL).ListRepositories(context.Background())
	require.NoError(t, err)
	require.Len(t, repos, 103)
	assert.Equal(t, "103", repos[102].ExternalID)
	assert.Equal(t, "acme/repo-103", repos[102].FullName)
	assert.Equal(t, "main", repos[0].DefaultBranch)
}

func TestTokenClientEnsureWebhookIsIdempotent(t *testing.T) {
	const hookURL = "https://issues.example.com/api/v1/integrations/github/webhook"

	var mu sync.Mutex
	existing := []map[string]any{}
	var created, patched int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/repos/acme/repo/hooks":
			_ = json.NewEncoder(w).Encode(existing)
		case r.Method == http.MethodPost && r.URL.Path == "/repos/acme/repo/hooks":
			var body struct {
				Events []string       `json:"events"`
				Config map[string]any `json:"config"`
			}
			assert.NoError(t, json.NewDecoder(r.Body).Decode(&body))
			assert.Equal(t, []string{"pull_request"}, body.Events)
			assert.Equal(t, hookURL, body.Config["url"])
			assert.Equal(t, "s3cr3t", body.Config["secret"])
			created++
			_ = json.NewEncoder(w).Encode(map[string]any{"id": 77})
		case r.Method == http.MethodPatch && r.URL.Path == "/repos/acme/repo/hooks/77":
			patched++
			_ = json.NewEncoder(w).Encode(map[string]any{"id": 77})
		default:
			http.Error(w, "unexpected "+r.Method+" "+r.URL.Path, http.StatusTeapot)
		}
	}))
	defer srv.Close()

	client := github.NewTokenClient("tok", srv.URL)
	id, err := client.EnsureWebhook(context.Background(), "acme/repo", hookURL, "s3cr3t")
	require.NoError(t, err)
	assert.Equal(t, int64(77), id)
	assert.Equal(t, 1, created)
	assert.Equal(t, 0, patched)

	// Once the hook exists it is updated in place rather than duplicated.
	mu.Lock()
	existing = []map[string]any{{"id": 77, "config": map[string]any{"url": hookURL}}}
	mu.Unlock()
	id, err = client.EnsureWebhook(context.Background(), "acme/repo", hookURL, "s3cr3t")
	require.NoError(t, err)
	assert.Equal(t, int64(77), id)
	assert.Equal(t, 1, created)
	assert.Equal(t, 1, patched)
}

func TestTokenClientWebhookForbiddenExplainsScope(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		_, _ = w.Write([]byte(`{"message":"Resource not accessible by personal access token"}`))
	}))
	defer srv.Close()

	_, err := github.NewTokenClient("tok", srv.URL).EnsureWebhook(context.Background(), "acme/repo", "https://x", "s")
	require.Error(t, err)
	appErr, ok := apperr.As(err)
	require.True(t, ok)
	assert.Equal(t, "github_forbidden", appErr.Code)
	assert.Contains(t, appErr.Message, "admin access")
}
