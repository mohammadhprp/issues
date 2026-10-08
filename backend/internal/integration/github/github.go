// Package github provides GitHub App authentication helpers used by the
// integration package: private-key parsing, app JWT generation and (optional)
// repository discovery.
package github

import (
	"context"
	"crypto/rsa"
	"crypto/x509"
	"encoding/pem"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
)

// Client wraps GitHub App credentials.
type Client struct {
	AppID         string
	PrivateKeyPEM string
}

// Repository is a discovered repository.
type Repository struct {
	ExternalID    string
	FullName      string
	URL           string
	DefaultBranch string
}

// NewClient builds a GitHub client from configuration.
func NewClient(cfg *config.Config) *Client {
	if cfg == nil {
		return &Client{}
	}
	return &Client{AppID: cfg.GitHubAppID, PrivateKeyPEM: cfg.GitHubAppPrivateKey}
}

// Configured reports whether an app id and private key are present.
func (c *Client) Configured() bool {
	return c != nil && c.AppID != "" && strings.TrimSpace(c.PrivateKeyPEM) != ""
}

// ParsePrivateKey parses a PKCS#1 or PKCS#8 RSA private key from PEM. Surrounding
// whitespace and literal "\n" sequences are normalized first.
func ParsePrivateKey(pemStr string) (*rsa.PrivateKey, error) {
	pemStr = strings.TrimSpace(strings.ReplaceAll(pemStr, `\n`, "\n"))
	block, _ := pem.Decode([]byte(pemStr))
	if block == nil {
		return nil, errors.New("invalid PEM private key")
	}
	if key, err := x509.ParsePKCS1PrivateKey(block.Bytes); err == nil {
		return key, nil
	}
	parsed, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		return nil, err
	}
	key, ok := parsed.(*rsa.PrivateKey)
	if !ok {
		return nil, errors.New("private key is not RSA")
	}
	return key, nil
}

// AppJWT signs a short-lived RS256 JWT for GitHub App authentication.
func (c *Client) AppJWT(now time.Time) (string, error) {
	if !c.Configured() {
		return "", apperr.Invalid("github_not_configured", "GitHub App is not configured")
	}
	key, err := ParsePrivateKey(c.PrivateKeyPEM)
	if err != nil {
		return "", apperr.Invalid("github_private_key_invalid", "GitHub App private key is invalid")
	}
	claims := jwt.RegisteredClaims{
		Issuer:    c.AppID,
		IssuedAt:  jwt.NewNumericDate(now.Add(-60 * time.Second)),
		ExpiresAt: jwt.NewNumericDate(now.Add(9 * time.Minute)),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
	return token.SignedString(key)
}

// DiscoverRepositories lists repositories for an installation. It is intentionally
// minimal: it returns a typed error rather than performing GitHub API calls until
// an installation token flow is added.
func (c *Client) DiscoverRepositories(ctx context.Context, installID string) ([]Repository, error) {
	if !c.Configured() {
		return nil, apperr.Invalid("github_not_configured", "GitHub App is not configured")
	}
	if strings.TrimSpace(installID) == "" {
		return nil, apperr.Invalid("invalid_install_id", "install_id is required")
	}
	return nil, apperr.New("github_discovery_unavailable",
		"GitHub repository discovery requires an installation token", http.StatusNotImplemented)
}
