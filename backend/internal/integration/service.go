package integration

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/activity"
	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/integration/github"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

// Service implements integration business rules and the webhook outbox handler.
type Service struct {
	repo     *Repository
	db       *gorm.DB
	cfg      *config.Config
	activity *activity.Recorder
}

// NewService builds the integration service.
func NewService(repo *Repository, db *gorm.DB, cfg *config.Config) *Service {
	return &Service{repo: repo, db: db, cfg: cfg, activity: activity.NewRecorder()}
}

// ------------------------------------------------------------- integrations --

// ListIntegrations lists a workspace's integrations.
func (s *Service) ListIntegrations(ctx context.Context, workspaceID string) ([]IntegrationDTO, error) {
	rows, err := s.repo.ListIntegrations(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	out := make([]IntegrationDTO, 0, len(rows))
	for i := range rows {
		out = append(out, integrationDTO(&rows[i]))
	}
	return out, nil
}

// ConnectGitHub links GitHub to the workspace. A personal access token validates
// against the GitHub API, is stored encrypted and imports the repositories it can
// read. Without a token the legacy GitHub App installation id is recorded.
func (s *Service) ConnectGitHub(ctx context.Context, workspaceID, actorID string, in ConnectGitHubInput) (*IntegrationDTO, error) {
	c := &model.CodeIntegration{
		WorkspaceID: workspaceID, Provider: "github", Status: "connected",
		Config: datatypes.JSON([]byte("{}")),
	}
	if strings.TrimSpace(in.InstallID) != "" {
		id := strings.TrimSpace(in.InstallID)
		c.InstallID = &id
	}
	if actorID != "" {
		c.CreatedBy = &actorID
	}
	var repos []github.Repository
	if token := strings.TrimSpace(in.AccessToken); token != "" {
		if s.cfg == nil || s.cfg.EncryptionKey == "" {
			return nil, apperr.Invalid("encryption_not_configured", "ENCRYPTION_KEY is not configured; cannot store the GitHub token")
		}
		client := github.NewTokenClient(token, github.DefaultAPIURL)
		login, err := client.Viewer(ctx)
		if err != nil {
			return nil, err
		}
		if repos, err = client.ListRepositories(ctx); err != nil {
			return nil, err
		}
		enc, err := crypto.Encrypt(s.cfg.EncryptionKey, token)
		if err != nil {
			return nil, err
		}
		c.SecretsEnc = enc
		c.ExternalURL = strPtr("https://github.com")
		if cfgJSON, err := json.Marshal(map[string]any{"auth": "token", "login": login}); err == nil {
			c.Config = datatypes.JSON(cfgJSON)
		}
	} else if existing, err := s.repo.GetIntegration(ctx, workspaceID, "github"); err == nil {
		c.SecretsEnc = existing.SecretsEnc
	}
	if err := s.repo.UpsertIntegration(ctx, c); err != nil {
		return nil, err
	}
	got, err := s.repo.GetIntegration(ctx, workspaceID, "github")
	if err != nil {
		return nil, err
	}
	if err := s.upsertGitHubRepositories(ctx, got, repos); err != nil {
		return nil, err
	}
	dto := integrationDTO(got)
	return &dto, nil
}

// SyncRepositories re-imports the repositories a GitHub token can read.
func (s *Service) SyncRepositories(ctx context.Context, workspaceID, integrationID string) ([]RepositoryDTO, error) {
	integration, err := s.requireIntegration(ctx, workspaceID, integrationID)
	if err != nil {
		return nil, err
	}
	client, err := s.githubTokenClient(integration)
	if err != nil {
		return nil, err
	}
	repos, err := client.ListRepositories(ctx)
	if err != nil {
		return nil, err
	}
	if err := s.upsertGitHubRepositories(ctx, integration, repos); err != nil {
		return nil, err
	}
	return s.ListRepositories(ctx, workspaceID, integrationID)
}

func (s *Service) upsertGitHubRepositories(ctx context.Context, integration *model.CodeIntegration, repos []github.Repository) error {
	for _, r := range repos {
		repo := &model.ExternalRepository{
			WorkspaceID: integration.WorkspaceID, IntegrationID: integration.ID,
			Provider: "github", ExternalID: r.ExternalID, FullName: r.FullName,
			Metadata: datatypes.JSON([]byte("{}")),
		}
		if r.URL != "" {
			repo.URL = &r.URL
		}
		if r.DefaultBranch != "" {
			repo.DefaultBranch = &r.DefaultBranch
		}
		if err := s.repo.UpsertRepository(ctx, repo); err != nil {
			return err
		}
	}
	return nil
}

// githubTokenClient returns a GitHub client for the integration's stored token.
func (s *Service) githubTokenClient(integration *model.CodeIntegration) (*github.TokenClient, error) {
	if len(integration.SecretsEnc) == 0 {
		return nil, apperr.Invalid("github_token_missing", "Connect GitHub with a personal access token first")
	}
	if s.cfg == nil || s.cfg.EncryptionKey == "" {
		return nil, apperr.Invalid("encryption_not_configured", "ENCRYPTION_KEY is not configured; cannot read the GitHub token")
	}
	token, err := crypto.Decrypt(s.cfg.EncryptionKey, integration.SecretsEnc)
	if err != nil {
		return nil, err
	}
	return github.NewTokenClient(token, github.DefaultAPIURL), nil
}

// ensureGitHubWebhook registers the pull_request webhook on a repository when the
// workspace connected GitHub with a token. Token-less (App) connections are not
// touched.
func (s *Service) ensureGitHubWebhook(ctx context.Context, integration *model.CodeIntegration, repo *model.ExternalRepository) error {
	if integration.Provider != "github" || len(integration.SecretsEnc) == 0 {
		return nil
	}
	if s.cfg == nil || s.cfg.GitHubWebhookSecret == "" {
		return apperr.Invalid("github_webhook_secret_missing", "GITHUB_WEBHOOK_SECRET is not configured; cannot create the GitHub webhook")
	}
	client, err := s.githubTokenClient(integration)
	if err != nil {
		return err
	}
	hookURL := strings.TrimRight(s.cfg.APIURL, "/") + "/api/v1/integrations/github/webhook"
	_, err = client.EnsureWebhook(ctx, repo.FullName, hookURL, s.cfg.GitHubWebhookSecret)
	return err
}

// ConnectGitLab links a GitLab instance (and optional access token) to the workspace.
func (s *Service) ConnectGitLab(ctx context.Context, workspaceID, actorID string, in ConnectGitLabInput) (*IntegrationDTO, error) {
	baseURL := strings.TrimSpace(in.BaseURL)
	if baseURL == "" && s.cfg != nil {
		baseURL = s.cfg.GitLabBaseURL
	}
	if baseURL == "" {
		baseURL = "https://gitlab.com"
	}
	status := "pending"
	if strings.TrimSpace(in.AccessToken) != "" {
		status = "connected"
	}
	c := &model.CodeIntegration{
		WorkspaceID: workspaceID, Provider: "gitlab", Status: status,
		ExternalURL: &baseURL,
		Config:      datatypes.JSON([]byte("{}")),
	}
	if actorID != "" {
		c.CreatedBy = &actorID
	}
	if cfgJSON, err := json.Marshal(map[string]any{"base_url": baseURL}); err == nil {
		c.Config = datatypes.JSON(cfgJSON)
	}
	if token := strings.TrimSpace(in.AccessToken); token != "" {
		if s.cfg == nil || s.cfg.EncryptionKey == "" {
			return nil, apperr.Invalid("encryption_not_configured", "ENCRYPTION_KEY is not configured; cannot store the GitLab token")
		}
		enc, err := crypto.Encrypt(s.cfg.EncryptionKey, token)
		if err != nil {
			return nil, err
		}
		c.SecretsEnc = enc
	} else if existing, err := s.repo.GetIntegration(ctx, workspaceID, "gitlab"); err == nil {
		c.SecretsEnc = existing.SecretsEnc
	}
	if err := s.repo.UpsertIntegration(ctx, c); err != nil {
		return nil, err
	}
	got, err := s.repo.GetIntegration(ctx, workspaceID, "gitlab")
	if err != nil {
		return nil, err
	}
	dto := integrationDTO(got)
	return &dto, nil
}

// ListRepositories lists the repositories discovered for an integration.
func (s *Service) ListRepositories(ctx context.Context, workspaceID, integrationID string) ([]RepositoryDTO, error) {
	if _, err := s.requireIntegration(ctx, workspaceID, integrationID); err != nil {
		return nil, err
	}
	rows, err := s.repo.ListRepositories(ctx, integrationID)
	if err != nil {
		return nil, err
	}
	out := make([]RepositoryDTO, 0, len(rows))
	for i := range rows {
		out = append(out, repositoryDTO(&rows[i]))
	}
	return out, nil
}

// LinkRepository links an external repository to a project and seeds default
// status mappings for that project/provider.
func (s *Service) LinkRepository(ctx context.Context, workspaceID, integrationID, repoID, projectID string) (*RepositoryDTO, error) {
	integration, err := s.requireIntegration(ctx, workspaceID, integrationID)
	if err != nil {
		return nil, err
	}
	repo, err := s.repo.GetRepository(ctx, repoID)
	if err != nil {
		return nil, err
	}
	if repo.IntegrationID != integrationID || repo.WorkspaceID != workspaceID {
		return nil, apperr.NotFound("repository_not_found", "Repository not found")
	}
	if projectID == "" {
		return nil, apperr.Invalid("invalid_project", "project_id is required")
	}
	ok, err := s.repo.ProjectInWorkspace(ctx, projectID, workspaceID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, apperr.NotFound("project_not_found", "Project not found")
	}
	if err := s.ensureGitHubWebhook(ctx, integration, repo); err != nil {
		return nil, err
	}
	pid := projectID
	if err := s.repo.LinkRepository(ctx, &repo.ID, &pid); err != nil {
		return nil, err
	}
	if err := s.EnsureDefaultMappings(ctx, projectID, integration.Provider); err != nil {
		return nil, err
	}
	repo.ProjectID = &pid
	dto := repositoryDTO(repo)
	return &dto, nil
}

// EnsureDefaultMappings seeds draft/open -> review and merged -> done mappings.
// Closed-unmerged intentionally has no mapping (leaves the issue unchanged).
func (s *Service) EnsureDefaultMappings(ctx context.Context, projectID, provider string) error {
	for state, category := range DefaultStatusCategories {
		status, err := s.repo.StatusByCategory(ctx, projectID, category)
		if err != nil {
			return err
		}
		if status == nil {
			continue
		}
		m := &model.IntegrationStatusMapping{
			ProjectID: projectID, Provider: provider, ExternalState: state, StatusID: status.ID,
		}
		if err := s.repo.UpsertStatusMapping(ctx, m); err != nil {
			return err
		}
	}
	return nil
}

// ListStatusMappings returns a project's mappings for a provider.
func (s *Service) ListStatusMappings(ctx context.Context, projectID, provider string) ([]StatusMappingDTO, error) {
	return s.repo.ListStatusMappings(ctx, projectID, provider)
}

// WebhookHealth returns the health panel data for an integration.
func (s *Service) WebhookHealth(ctx context.Context, workspaceID, integrationID string) (*WebhookHealthDTO, error) {
	integration, err := s.requireIntegration(ctx, workspaceID, integrationID)
	if err != nil {
		return nil, err
	}
	row, err := s.repo.WebhookHealth(ctx, integration.Provider)
	if err != nil {
		return nil, err
	}
	return &WebhookHealthDTO{
		Connected: integration.Status == "connected", LastEvent: row.LastEvent,
		LastSuccess: row.LastSuccess, LastError: row.LastError,
		Received: row.Received, Processed: row.Processed, Failed: row.Failed,
	}, nil
}

// ListWebhookDeliveries lists recent deliveries for an integration's provider.
func (s *Service) ListWebhookDeliveries(ctx context.Context, workspaceID, integrationID string, limit int) ([]WebhookDeliveryDTO, error) {
	integration, err := s.requireIntegration(ctx, workspaceID, integrationID)
	if err != nil {
		return nil, err
	}
	rows, err := s.repo.ListWebhookDeliveries(ctx, integration.Provider, limit)
	if err != nil {
		return nil, err
	}
	out := make([]WebhookDeliveryDTO, 0, len(rows))
	for i := range rows {
		out = append(out, webhookDeliveryDTO(&rows[i]))
	}
	return out, nil
}

// ReplayWebhook re-enqueues processing for a stored delivery.
func (s *Service) ReplayWebhook(ctx context.Context, workspaceID, deliveryID string) error {
	d, err := s.repo.GetWebhookDelivery(ctx, deliveryID)
	if err != nil {
		return err
	}
	if _, err := s.repo.GetIntegration(ctx, workspaceID, d.Provider); err != nil {
		return err
	}
	if err := s.repo.UpdateWebhookDelivery(ctx, d.ID, map[string]any{
		"processing_status": "received", "error_message": nil, "processed_at": nil,
	}); err != nil {
		return err
	}
	return outbox.EnqueueTx(ctx, s.db, outbox.Event{
		AggregateType: "webhook_delivery", AggregateID: &d.ID,
		EventType: outbox.EventWebhookReceived,
		Payload:   map[string]any{"delivery_id": d.ID, "provider": d.Provider, "force": true},
	})
}

// DeliveryProvider returns the provider of a stored webhook delivery.
func (s *Service) DeliveryProvider(ctx context.Context, deliveryID string) (string, error) {
	d, err := s.repo.GetWebhookDelivery(ctx, deliveryID)
	if err != nil {
		return "", err
	}
	return d.Provider, nil
}

// IntegrationsByProvider lists every integration for a provider across workspaces.
func (s *Service) IntegrationsByProvider(ctx context.Context, provider string) ([]IntegrationDTO, error) {
	rows, err := s.repo.ListIntegrationsByProvider(ctx, provider)
	if err != nil {
		return nil, err
	}
	out := make([]IntegrationDTO, 0, len(rows))
	for i := range rows {
		out = append(out, integrationDTO(&rows[i]))
	}
	return out, nil
}

func (s *Service) requireIntegration(ctx context.Context, workspaceID, integrationID string) (*model.CodeIntegration, error) {
	integration, err := s.repo.GetIntegrationByID(ctx, integrationID)
	if err != nil {
		return nil, err
	}
	if integration.WorkspaceID != workspaceID {
		return nil, apperr.NotFound("integration_not_found", "Integration not found")
	}
	return integration, nil
}

// ------------------------------------------------------------------ webhooks

// IngestResult reports how a webhook was accepted.
type IngestResult struct {
	Status     int
	DeliveryID string
}

// IngestGitHubWebhook verifies, persists and asynchronously enqueues a delivery.
func (s *Service) IngestGitHubWebhook(ctx context.Context, headers http.Header, body []byte) (*IngestResult, error) {
	secret := ""
	if s.cfg != nil {
		secret = s.cfg.GitHubWebhookSecret
	}
	valid := VerifyGitHubSignature(secret, body, headers.Get("X-Hub-Signature-256"))
	return s.ingest(ctx, "github", headers.Get("X-GitHub-Delivery"), headers.Get("X-GitHub-Event"), body, valid)
}

// IngestGitLabWebhook verifies, persists and asynchronously enqueues a delivery.
func (s *Service) IngestGitLabWebhook(ctx context.Context, headers http.Header, body []byte) (*IngestResult, error) {
	secret := ""
	if s.cfg != nil {
		secret = s.cfg.GitLabWebhookSecret
	}
	valid := VerifyGitLabToken(secret, headers.Get("X-Gitlab-Token"))
	deliveryID := headers.Get("X-Gitlab-Event-UUID")
	return s.ingest(ctx, "gitlab", deliveryID, headers.Get("X-Gitlab-Event"), body, valid)
}

func (s *Service) ingest(ctx context.Context, provider, deliveryID, eventType string, body []byte, valid bool) (*IngestResult, error) {
	if deliveryID != "" {
		if existing, err := s.repo.FindWebhookDelivery(ctx, provider, deliveryID); err == nil && existing != nil {
			return &IngestResult{Status: http.StatusOK, DeliveryID: existing.ID}, nil
		}
	}
	payload := body
	if len(payload) == 0 {
		payload = []byte("{}")
	}
	d := &model.WebhookDelivery{
		Provider: provider, SignatureValid: valid, ProcessingStatus: "received",
		ReceivedAt: time.Now().UTC(), PayloadJSON: datatypes.JSON(payload),
	}
	if deliveryID != "" {
		d.ExternalDeliveryID = &deliveryID
	}
	if eventType != "" {
		d.EventType = &eventType
	}
	if err := s.repo.CreateWebhookDelivery(ctx, d); err != nil {
		if existing, ferr := s.repo.FindWebhookDelivery(ctx, provider, deliveryID); ferr == nil && existing != nil {
			return &IngestResult{Status: http.StatusOK, DeliveryID: existing.ID}, nil
		}
		return nil, err
	}
	if !valid {
		msg := "signature verification failed"
		_ = s.repo.UpdateWebhookDelivery(ctx, d.ID, map[string]any{
			"processing_status": "ignored", "error_message": msg, "processed_at": time.Now().UTC(),
		})
		return nil, apperr.New("invalid_signature", "Webhook signature verification failed", http.StatusUnauthorized)
	}
	if err := outbox.EnqueueTx(ctx, s.db, outbox.Event{
		AggregateType: "webhook_delivery", AggregateID: &d.ID,
		EventType: outbox.EventWebhookReceived,
		Payload:   map[string]any{"delivery_id": d.ID, "provider": provider},
	}); err != nil {
		return nil, err
	}
	return &IngestResult{Status: http.StatusAccepted, DeliveryID: d.ID}, nil
}

// ------------------------------------------------ webhook outbox processing

// RegisterOutboxHandlers wires the webhook processing handler.
func (s *Service) RegisterOutboxHandlers(w *outbox.Worker) {
	if w == nil {
		return
	}
	w.Handle(outbox.EventWebhookReceived, s.handleWebhookReceived)
}

func (s *Service) handleWebhookReceived(ctx context.Context, payload map[string]any) error {
	deliveryID := str(payload["delivery_id"])
	if deliveryID == "" {
		return nil
	}
	d, err := s.repo.GetWebhookDelivery(ctx, deliveryID)
	if err != nil {
		return err
	}
	if d.ProcessingStatus == "processed" && payload["force"] != true {
		return nil // idempotent
	}
	if err := s.repo.UpdateWebhookDelivery(ctx, d.ID, map[string]any{
		"processing_status": "processing", "attempts": gorm.Expr("attempts + 1"),
	}); err != nil {
		return err
	}
	if err := s.processDelivery(ctx, d); err != nil {
		msg := err.Error()
		_ = s.repo.UpdateWebhookDelivery(ctx, d.ID, map[string]any{
			"processing_status": "failed", "error_message": msg,
		})
		return err
	}
	_ = s.repo.UpdateWebhookDelivery(ctx, d.ID, map[string]any{
		"processing_status": "processed", "processed_at": time.Now().UTC(), "error_message": nil,
	})
	return nil
}

func (s *Service) processDelivery(ctx context.Context, d *model.WebhookDelivery) error {
	var (
		items []normalizedItem
		err   error
	)
	switch d.Provider {
	case "github":
		items, err = ParseGitHubWebhook(derefPtr(d.EventType), d.PayloadJSON)
	case "gitlab":
		items, err = ParseGitLabWebhook(derefPtr(d.EventType), d.PayloadJSON)
	default:
		return nil
	}
	if err != nil {
		return err
	}
	for _, item := range items {
		if err := s.processItem(ctx, item); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) processItem(ctx context.Context, item normalizedItem) error {
	repo, err := s.repo.GetRepositoryByExternal(ctx, item.Provider, item.RepoExternalID)
	if err != nil {
		return err
	}
	if repo == nil {
		repo, err = s.ensureRepository(ctx, item)
		if err != nil {
			return err
		}
	}
	if repo == nil || repo.ProjectID == nil {
		// Repository is not linked to a project: nothing to attribute the event to.
		return nil
	}
	codeItem := &model.ExternalCodeItem{
		RepositoryID: repo.ID, Provider: item.Provider, ExternalID: item.ExternalID,
		Number: item.Number, Kind: item.Kind, State: item.State, IsDraft: item.IsDraft,
		Title: item.Title, URL: strPtr(item.URL), AuthorName: strPtr(item.AuthorName),
		AuthorAvatar: strPtr(item.AuthorAvatar), SourceBranch: strPtr(item.SourceBranch),
		BaseBranch: strPtr(item.BaseBranch), OpenedAt: item.OpenedAt, UpdatedAt: item.UpdatedAt,
		MergedAt: item.MergedAt, ClosedAt: item.ClosedAt, RawPayload: datatypes.JSON(item.Raw),
	}
	itemID, err := s.repo.UpsertCodeItem(ctx, codeItem)
	if err != nil {
		return err
	}
	_ = s.repo.CreateCodeEvent(ctx, &model.ExternalCodeEvent{
		ExternalCodeItemID: itemID, EventType: item.Action, Payload: datatypes.JSON(item.Raw),
	})

	keys := ExtractIssueKeysFromPR(item.Title, item.Body, item.SourceBranch)
	issues, err := s.repo.FindIssuesByKeys(ctx, keys)
	if err != nil {
		return err
	}
	for i := range issues {
		issue := issues[i]
		created, err := s.repo.LinkIssueCode(ctx, s.db, issue.ID, itemID)
		if err != nil {
			return err
		}
		if created {
			_ = s.activity.Record(ctx, s.db, activity.Event{
				WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
				EventType: activity.EventCodeLinked,
				Metadata: map[string]any{
					"provider": item.Provider, "kind": item.Kind, "state": item.State,
					"number": item.Number, "title": item.Title, "url": item.URL,
				},
			})
		}
		if err := s.applyStatusMapping(ctx, &issue, item.Provider, item.State); err != nil {
			return err
		}
	}
	return nil
}

// ensureRepository creates an unlinked repository row for a provider when exactly
// one workspace integration exists (so webhook history is retained before an
// admin links the repository to a project). It returns nil when ambiguous.
func (s *Service) ensureRepository(ctx context.Context, item normalizedItem) (*model.ExternalRepository, error) {
	if item.RepoExternalID == "" {
		return nil, nil
	}
	integrations, err := s.repo.ListIntegrationsByProvider(ctx, item.Provider)
	if err != nil {
		return nil, err
	}
	if len(integrations) != 1 {
		return nil, nil
	}
	repo := &model.ExternalRepository{
		WorkspaceID: integrations[0].WorkspaceID, IntegrationID: integrations[0].ID,
		Provider: item.Provider, ExternalID: item.RepoExternalID, FullName: item.RepoFullName,
		Metadata: datatypes.JSON([]byte("{}")),
	}
	if item.RepoURL != "" {
		repo.URL = &item.RepoURL
	}
	if item.RepoDefaultBranch != "" {
		repo.DefaultBranch = &item.RepoDefaultBranch
	}
	if err := s.repo.UpsertRepository(ctx, repo); err != nil {
		return nil, err
	}
	return s.repo.GetRepositoryByExternal(ctx, item.Provider, item.RepoExternalID)
}

func (s *Service) applyStatusMapping(ctx context.Context, issue *model.Issue, provider, state string) error {
	mapping, err := s.repo.GetMapping(ctx, issue.ProjectID, provider, state)
	if err != nil {
		return err
	}
	if mapping == nil || mapping.StatusID == issue.StatusID {
		return nil
	}
	status, err := s.repo.GetStatus(ctx, mapping.StatusID)
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	fields := map[string]any{"status_id": mapping.StatusID, "updated_at": now}
	if status.IsTerminal {
		fields["completed_at"] = now
	} else {
		fields["completed_at"] = nil
	}
	if err := s.repo.UpdateIssue(ctx, s.db, issue.ID, fields); err != nil {
		return err
	}
	oldValue := issue.StatusID
	newValue := mapping.StatusID
	_ = s.activity.Record(ctx, s.db, activity.Event{
		WorkspaceID: issue.WorkspaceID, ProjectID: &issue.ProjectID, IssueID: &issue.ID,
		EventType: activity.EventCodeStateChanged, Field: strPtr("status_id"),
		OldValue: &oldValue, NewValue: &newValue,
		Metadata: map[string]any{"provider": provider, "state": state},
	})
	return nil
}

// ------------------------------------------------------------------- helpers

func str(v any) string {
	if v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return ""
}

func strPtr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func derefPtr(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
