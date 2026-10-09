package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds all runtime configuration, loaded from environment variables.
type Config struct {
	AppEnv string
	AppURL string
	APIURL string
	Port   string

	CORSAllowedOrigins []string

	DatabaseURL string

	SessionCookieName string
	SessionTTL        time.Duration

	JWTSecret string
	JWTTTL    time.Duration

	EncryptionKey string // 32-byte key, hex or raw; used for secret encryption

	// SuperAdminEmails are lowercased. Matching accounts are super admins.
	SuperAdminEmails []string
	// Defaults for platform settings, used until a super admin saves a value.
	AllowRegistration      bool
	AllowWorkspaceCreation bool

	S3Endpoint       string
	S3PublicEndpoint string // browser-reachable endpoint used when signing URLs
	S3Region         string
	S3Bucket         string
	S3AccessKey      string
	S3SecretKey      string
	S3ForcePathStyle bool

	SMTPHost      string
	SMTPPort      int
	SMTPUsername  string
	SMTPPassword  string
	SMTPFromEmail string
	SMTPFromName  string

	GitHubAppID            string
	GitHubAppPrivateKey    string
	GitHubAppWebhookSecret string
	GitHubAppClientID      string
	GitHubAppClientSecret  string
	GitHubWebhookSecret    string

	GitLabBaseURL       string
	GitLabClientID      string
	GitLabClientSecret  string
	GitLabWebhookSecret string

	WorkerEnabled bool
}

// Load reads configuration from the environment.
func Load() (*Config, error) {
	ttl := 720 * time.Hour
	if v := os.Getenv("SESSION_TTL"); v != "" {
		if d, err := time.ParseDuration(v); err == nil {
			ttl = d
		}
	}
	jwtTTL := ttl
	if v := os.Getenv("JWT_TTL"); v != "" {
		if d, err := time.ParseDuration(v); err == nil {
			jwtTTL = d
		}
	}
	port := env("PORT", "8080")
	c := &Config{
		AppEnv: env("APP_ENV", "development"),
		AppURL: env("APP_URL", "http://localhost:3000"),
		APIURL: env("API_URL", "http://localhost:8080"),
		Port:   port,

		CORSAllowedOrigins: splitCSV(os.Getenv("CORS_ALLOWED_ORIGINS")),

		DatabaseURL: env("DATABASE_URL", "postgres://issues:issues@localhost:5432/issues?sslmode=disable"),

		SessionCookieName: env("SESSION_COOKIE_NAME", "issues_session"),
		SessionTTL:        ttl,

		JWTSecret: env("JWT_SECRET", "dev-insecure-jwt-secret-change-me"),
		JWTTTL:    jwtTTL,

		EncryptionKey: env("ENCRYPTION_KEY", ""),

		SuperAdminEmails:       lowerAll(splitCSV(os.Getenv("SUPER_ADMIN_EMAILS"))),
		AllowRegistration:      envBool("ALLOW_REGISTRATION", true),
		AllowWorkspaceCreation: envBool("ALLOW_WORKSPACE_CREATION", true),

		S3Endpoint:       os.Getenv("S3_ENDPOINT"),
		S3PublicEndpoint: os.Getenv("S3_PUBLIC_ENDPOINT"),
		S3Region:         env("S3_REGION", "us-east-1"),
		S3Bucket:         env("S3_BUCKET", "issues"),
		S3AccessKey:      os.Getenv("S3_ACCESS_KEY"),
		S3SecretKey:      os.Getenv("S3_SECRET_KEY"),
		S3ForcePathStyle: envBool("S3_FORCE_PATH_STYLE", true),

		SMTPHost:      os.Getenv("SMTP_HOST"),
		SMTPPort:      envInt("SMTP_PORT", 587),
		SMTPUsername:  os.Getenv("SMTP_USERNAME"),
		SMTPPassword:  os.Getenv("SMTP_PASSWORD"),
		SMTPFromEmail: os.Getenv("SMTP_FROM_EMAIL"),
		SMTPFromName:  env("SMTP_FROM_NAME", "Issues"),

		GitHubAppID:            os.Getenv("GITHUB_APP_ID"),
		GitHubAppPrivateKey:    os.Getenv("GITHUB_APP_PRIVATE_KEY"),
		GitHubAppWebhookSecret: os.Getenv("GITHUB_APP_WEBHOOK_SECRET"),
		GitHubAppClientID:      os.Getenv("GITHUB_APP_CLIENT_ID"),
		GitHubAppClientSecret:  os.Getenv("GITHUB_APP_CLIENT_SECRET"),
		GitHubWebhookSecret:    os.Getenv("GITHUB_WEBHOOK_SECRET"),

		GitLabBaseURL:       env("GITLAB_BASE_URL", "https://gitlab.com"),
		GitLabClientID:      os.Getenv("GITLAB_CLIENT_ID"),
		GitLabClientSecret:  os.Getenv("GITLAB_CLIENT_SECRET"),
		GitLabWebhookSecret: os.Getenv("GITLAB_WEBHOOK_SECRET"),

		WorkerEnabled: envBool("WORKER_ENABLED", true),
	}
	if c.GitHubWebhookSecret == "" {
		c.GitHubWebhookSecret = c.GitHubAppWebhookSecret
	}
	if c.DatabaseURL == "" {
		return nil, fmt.Errorf("DATABASE_URL is required")
	}
	return c, nil
}

func (c *Config) IsProduction() bool { return c.AppEnv == "production" }

func (c *Config) CookieSecure() bool { return c.IsProduction() }

// IsSuperAdminEmail reports whether an email is listed in SUPER_ADMIN_EMAILS.
func (c *Config) IsSuperAdminEmail(email string) bool {
	email = strings.ToLower(strings.TrimSpace(email))
	for _, e := range c.SuperAdminEmails {
		if e == email {
			return true
		}
	}
	return false
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func envBool(k string, def bool) bool {
	v := strings.ToLower(os.Getenv(k))
	switch v {
	case "1", "true", "yes", "on":
		return true
	case "0", "false", "no", "off":
		return false
	}
	return def
}

func envInt(k string, def int) int {
	if v := os.Getenv(k); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

// splitCSV parses a comma-separated list, trimming whitespace and dropping empties.
func splitCSV(v string) []string {
	if strings.TrimSpace(v) == "" {
		return nil
	}
	parts := strings.Split(v, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// lowerAll lowercases and trims each element (emails compare case-insensitively).
func lowerAll(in []string) []string {
	out := make([]string, 0, len(in))
	for _, v := range in {
		if v = strings.ToLower(strings.TrimSpace(v)); v != "" {
			out = append(out, v)
		}
	}
	return out
}
