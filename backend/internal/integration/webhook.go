package integration

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/platform/apperr"
)

// maxWebhookBody caps inbound webhook payloads at 5 MB.
const maxWebhookBody = 5 << 20

// VerifyGitHubSignature validates the X-Hub-Signature-256 HMAC header.
func VerifyGitHubSignature(secret string, body []byte, signatureHeader string) bool {
	if secret == "" || signatureHeader == "" {
		return false
	}
	const prefix = "sha256="
	if !strings.HasPrefix(signatureHeader, prefix) {
		return false
	}
	want, err := hex.DecodeString(strings.TrimPrefix(signatureHeader, prefix))
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	return hmac.Equal(mac.Sum(nil), want)
}

// VerifyGitLabToken validates the X-Gitlab-Token header in constant time.
func VerifyGitLabToken(secret, token string) bool {
	if secret == "" || token == "" {
		return false
	}
	return hmac.Equal([]byte(secret), []byte(token))
}

// readWebhookBody reads a bounded request body.
func readWebhookBody(r *http.Request) ([]byte, error) {
	defer func() { _ = r.Body.Close() }()
	b, err := io.ReadAll(io.LimitReader(r.Body, maxWebhookBody+1))
	if err != nil {
		return nil, apperr.Invalid("invalid_body", "Could not read webhook body")
	}
	if len(b) > maxWebhookBody {
		return nil, apperr.Invalid("body_too_large", "Webhook payload is too large")
	}
	return b, nil
}

// normalizedItem is a provider-neutral PR/MR extracted from a webhook.
type normalizedItem struct {
	Provider          string
	Kind              string
	RepoExternalID    string
	RepoFullName      string
	RepoURL           string
	RepoDefaultBranch string
	ExternalID        string
	Number            int
	State             string
	IsDraft           bool
	Title             string
	Body              string
	SourceBranch      string
	BaseBranch        string
	URL               string
	AuthorName        string
	AuthorAvatar      string
	OpenedAt          *time.Time
	UpdatedAt         *time.Time
	MergedAt          *time.Time
	ClosedAt          *time.Time
	Action            string
	Raw               json.RawMessage
}

// ParseGitHubWebhook normalizes a GitHub webhook into zero or more items.
func ParseGitHubWebhook(eventType string, body []byte) ([]normalizedItem, error) {
	if eventType != "pull_request" {
		return nil, nil
	}
	var payload struct {
		Action string `json:"action"`
		Number int    `json:"number"`
		PR     struct {
			ID        int64      `json:"id"`
			Number    int        `json:"number"`
			Title     string     `json:"title"`
			Body      string     `json:"body"`
			State     string     `json:"state"`
			Draft     bool       `json:"draft"`
			Merged    bool       `json:"merged"`
			HTMLURL   string     `json:"html_url"`
			CreatedAt string     `json:"created_at"`
			UpdatedAt string     `json:"updated_at"`
			MergedAt  *time.Time `json:"merged_at"`
			ClosedAt  *time.Time `json:"closed_at"`
			User      struct {
				Login     string `json:"login"`
				AvatarURL string `json:"avatar_url"`
			} `json:"user"`
			Head struct {
				Ref string `json:"ref"`
			} `json:"head"`
			Base struct {
				Ref string `json:"ref"`
			} `json:"base"`
		} `json:"pull_request"`
		Repository struct {
			ID            int64  `json:"id"`
			FullName      string `json:"full_name"`
			HTMLURL       string `json:"html_url"`
			DefaultBranch string `json:"default_branch"`
		} `json:"repository"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, apperr.Invalid("invalid_payload", "Malformed GitHub payload")
	}
	pr := payload.PR
	number := pr.Number
	if number == 0 {
		number = payload.Number
	}
	item := normalizedItem{
		Provider: "github", Kind: "pull_request",
		RepoExternalID:    strconv.FormatInt(payload.Repository.ID, 10),
		RepoFullName:      payload.Repository.FullName,
		RepoURL:           payload.Repository.HTMLURL,
		RepoDefaultBranch: payload.Repository.DefaultBranch,
		ExternalID:        strconv.FormatInt(pr.ID, 10),
		Number:            number,
		State:             NormalizeCodeState(pr.State, pr.Draft, pr.Merged),
		IsDraft:           pr.Draft,
		Title:             pr.Title,
		Body:              pr.Body,
		SourceBranch:      pr.Head.Ref,
		BaseBranch:        pr.Base.Ref,
		URL:               pr.HTMLURL,
		AuthorName:        pr.User.Login,
		AuthorAvatar:      pr.User.AvatarURL,
		OpenedAt:          ParseFlexibleTime(pr.CreatedAt),
		UpdatedAt:         ParseFlexibleTime(pr.UpdatedAt),
		MergedAt:          pr.MergedAt,
		ClosedAt:          pr.ClosedAt,
		Action:            payload.Action,
		Raw:               json.RawMessage(body),
	}
	if item.ExternalID == "0" || item.ExternalID == "" {
		item.ExternalID = strconv.Itoa(item.Number)
	}
	return []normalizedItem{item}, nil
}

// ParseGitLabWebhook normalizes a GitLab merge-request webhook into items.
func ParseGitLabWebhook(eventType string, body []byte) ([]normalizedItem, error) {
	if eventType != "merge_request" {
		return nil, nil
	}
	var payload struct {
		ObjectKind string `json:"object_kind"`
		User       struct {
			Name      string `json:"name"`
			Username  string `json:"username"`
			AvatarURL string `json:"avatar_url"`
		} `json:"user"`
		Project struct {
			ID                int64  `json:"id"`
			PathWithNamespace string `json:"path_with_namespace"`
			WebURL            string `json:"web_url"`
			DefaultBranch     string `json:"default_branch"`
		} `json:"project"`
		ObjectAttributes struct {
			ID             int64   `json:"id"`
			IID            int     `json:"iid"`
			Title          string  `json:"title"`
			Description    string  `json:"description"`
			State          string  `json:"state"`
			Action         string  `json:"action"`
			SourceBranch   string  `json:"source_branch"`
			TargetBranch   string  `json:"target_branch"`
			URL            string  `json:"url"`
			Draft          bool    `json:"draft"`
			WorkInProgress bool    `json:"work_in_progress"`
			CreatedAt      string  `json:"created_at"`
			UpdatedAt      string  `json:"updated_at"`
			MergedAt       *string `json:"merged_at"`
			ClosedAt       *string `json:"closed_at"`
		} `json:"object_attributes"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, apperr.Invalid("invalid_payload", "Malformed GitLab payload")
	}
	oa := payload.ObjectAttributes
	merged := strings.EqualFold(oa.State, "merged") || oa.MergedAt != nil
	draft := oa.Draft || oa.WorkInProgress
	item := normalizedItem{
		Provider: "gitlab", Kind: "merge_request",
		RepoExternalID:    strconv.FormatInt(payload.Project.ID, 10),
		RepoFullName:      payload.Project.PathWithNamespace,
		RepoURL:           payload.Project.WebURL,
		RepoDefaultBranch: payload.Project.DefaultBranch,
		ExternalID:        strconv.FormatInt(oa.ID, 10),
		Number:            oa.IID,
		State:             NormalizeCodeState(oa.State, draft, merged),
		IsDraft:           draft,
		Title:             oa.Title,
		Body:              oa.Description,
		SourceBranch:      oa.SourceBranch,
		BaseBranch:        oa.TargetBranch,
		URL:               oa.URL,
		AuthorName:        firstNonEmpty(payload.User.Name, payload.User.Username),
		AuthorAvatar:      payload.User.AvatarURL,
		OpenedAt:          ParseFlexibleTime(oa.CreatedAt),
		UpdatedAt:         ParseFlexibleTime(oa.UpdatedAt),
		MergedAt:          parseFlexibleTimePtr(oa.MergedAt),
		ClosedAt:          parseFlexibleTimePtr(oa.ClosedAt),
		Action:            firstNonEmpty(oa.Action, oa.State),
		Raw:               json.RawMessage(body),
	}
	if item.ExternalID == "0" || item.ExternalID == "" {
		item.ExternalID = strconv.Itoa(item.Number)
	}
	return []normalizedItem{item}, nil
}

// ParseFlexibleTime parses RFC3339 or the GitLab "2006-01-02 15:04:05 MST" form.
func ParseFlexibleTime(s string) *time.Time {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	for _, layout := range []string{time.RFC3339Nano, time.RFC3339, "2006-01-02 15:04:05 MST", "2006-01-02 15:04:05 -0700"} {
		if t, err := time.Parse(layout, s); err == nil {
			t = t.UTC()
			return &t
		}
	}
	return nil
}

func parseFlexibleTimePtr(s *string) *time.Time {
	if s == nil {
		return nil
	}
	return ParseFlexibleTime(*s)
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}
