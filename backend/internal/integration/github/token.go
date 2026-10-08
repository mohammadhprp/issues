package github

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/platform/apperr"
)

const (
	// DefaultAPIURL is the GitHub.com REST API base.
	DefaultAPIURL = "https://api.github.com"

	maxRepoPages = 50
	pageSize     = 100
)

// TokenClient calls the GitHub REST API with a personal access token (classic or
// fine-grained).
type TokenClient struct {
	token   string
	baseURL string
	http    *http.Client
}

// NewTokenClient builds a PAT-authenticated client. An empty baseURL uses DefaultAPIURL.
func NewTokenClient(token, baseURL string) *TokenClient {
	if strings.TrimSpace(baseURL) == "" {
		baseURL = DefaultAPIURL
	}
	return &TokenClient{
		token:   strings.TrimSpace(token),
		baseURL: strings.TrimRight(baseURL, "/"),
		http:    &http.Client{Timeout: 20 * time.Second},
	}
}

// Viewer validates the token and returns the login of its owner.
func (c *TokenClient) Viewer(ctx context.Context) (string, error) {
	var user struct {
		Login string `json:"login"`
	}
	if err := c.do(ctx, http.MethodGet, "/user", nil, &user); err != nil {
		return "", err
	}
	return user.Login, nil
}

// ListRepositories returns every repository the token can read.
func (c *TokenClient) ListRepositories(ctx context.Context) ([]Repository, error) {
	var out []Repository
	for page := 1; page <= maxRepoPages; page++ {
		var batch []struct {
			ID            int64  `json:"id"`
			FullName      string `json:"full_name"`
			HTMLURL       string `json:"html_url"`
			DefaultBranch string `json:"default_branch"`
		}
		path := fmt.Sprintf("/user/repos?per_page=%d&page=%d&sort=full_name&affiliation=owner,collaborator,organization_member",
			pageSize, page)
		if err := c.do(ctx, http.MethodGet, path, nil, &batch); err != nil {
			return nil, err
		}
		for _, r := range batch {
			out = append(out, Repository{
				ExternalID:    strconv.FormatInt(r.ID, 10),
				FullName:      r.FullName,
				URL:           r.HTMLURL,
				DefaultBranch: r.DefaultBranch,
			})
		}
		if len(batch) < pageSize {
			break
		}
	}
	return out, nil
}

// EnsureWebhook makes sure a pull_request webhook pointing at hookURL exists on
// the repository (owner/name) and signs deliveries with secret. It is idempotent:
// an existing hook for the same URL is updated rather than duplicated. It returns
// the hook id.
func (c *TokenClient) EnsureWebhook(ctx context.Context, fullName, hookURL, secret string) (int64, error) {
	var hooks []struct {
		ID     int64 `json:"id"`
		Config struct {
			URL string `json:"url"`
		} `json:"config"`
	}
	hooksPath := "/repos/" + fullName + "/hooks"
	if err := c.do(ctx, http.MethodGet, hooksPath+"?per_page=100", nil, &hooks); err != nil {
		return 0, err
	}
	body := map[string]any{
		"active": true,
		"events": []string{"pull_request"},
		"config": map[string]any{
			"url":          hookURL,
			"content_type": "json",
			"secret":       secret,
			"insecure_ssl": "0",
		},
	}
	for _, h := range hooks {
		if h.Config.URL != hookURL {
			continue
		}
		if err := c.do(ctx, http.MethodPatch, fmt.Sprintf("%s/%d", hooksPath, h.ID), body, nil); err != nil {
			return 0, err
		}
		return h.ID, nil
	}
	var created struct {
		ID int64 `json:"id"`
	}
	if err := c.do(ctx, http.MethodPost, hooksPath, body, &created); err != nil {
		return 0, err
	}
	return created.ID, nil
}

func (c *TokenClient) do(ctx context.Context, method, path string, in, out any) error {
	var body io.Reader
	if in != nil {
		raw, err := json.Marshal(in)
		if err != nil {
			return apperr.Internal(err)
		}
		body = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, body)
	if err != nil {
		return apperr.Internal(err)
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
	if in != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return apperr.Wrap("github_unreachable", "GitHub could not be reached", http.StatusBadGateway, err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode >= 300 {
		return githubError(resp)
	}
	if out == nil {
		return nil
	}
	if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
		return apperr.Wrap("github_invalid_response", "GitHub returned an unexpected response", http.StatusBadGateway, err)
	}
	return nil
}

func githubError(resp *http.Response) error {
	var payload struct {
		Message string `json:"message"`
	}
	_ = json.NewDecoder(io.LimitReader(resp.Body, 1<<16)).Decode(&payload)
	detail := payload.Message
	switch resp.StatusCode {
	case http.StatusUnauthorized:
		return apperr.Invalid("github_token_invalid", "GitHub rejected the access token")
	case http.StatusForbidden, http.StatusNotFound:
		msg := "GitHub denied access to the requested resource. The token needs read access to repositories and admin access to a repository to manage its webhooks"
		if detail != "" {
			msg += " (" + detail + ")"
		}
		return apperr.Forbidden("github_forbidden", msg)
	default:
		msg := fmt.Sprintf("GitHub returned status %d", resp.StatusCode)
		if detail != "" {
			msg += ": " + detail
		}
		return apperr.New("github_upstream_error", msg, http.StatusBadGateway)
	}
}
