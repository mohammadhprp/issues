// Package gitlab provides GitLab API helpers used by the integration package:
// access-token configuration and (optional) project discovery.
package gitlab

import (
	"context"
	"net/http"
	"strings"

	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
)

// Client wraps GitLab connection settings.
type Client struct {
	BaseURL string
	Token   string
}

// Project is a discovered GitLab project.
type Project struct {
	ExternalID        string
	PathWithNamespace string
	WebURL            string
	DefaultBranch     string
}

// NewClient builds a GitLab client from configuration.
func NewClient(cfg *config.Config) *Client {
	if cfg == nil {
		return &Client{}
	}
	return &Client{BaseURL: cfg.GitLabBaseURL}
}

// Configured reports whether an access token is present.
func (c *Client) Configured() bool { return c != nil && strings.TrimSpace(c.Token) != "" }

// DiscoverProjects lists accessible projects. It is intentionally minimal: it
// returns a typed error instead of performing GitLab API calls until an OAuth
// token exchange flow is added.
func (c *Client) DiscoverProjects(ctx context.Context) ([]Project, error) {
	if !c.Configured() {
		return nil, apperr.Invalid("gitlab_not_configured", "GitLab access token is not configured")
	}
	return nil, apperr.New("gitlab_discovery_unavailable",
		"GitLab project discovery is not implemented", http.StatusNotImplemented)
}
