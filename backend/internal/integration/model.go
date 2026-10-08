package integration

import (
	"encoding/json"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
)

// IntegrationDTO is the API representation of a workspace code integration.
type IntegrationDTO struct {
	ID          string          `json:"id"`
	WorkspaceID string          `json:"workspace_id"`
	Provider    string          `json:"provider"`
	Status      string          `json:"status"`
	InstallID   *string         `json:"install_id"`
	ExternalURL *string         `json:"external_url"`
	Config      json.RawMessage `json:"config"`
	CreatedAt   time.Time       `json:"created_at"`
	UpdatedAt   time.Time       `json:"updated_at"`
}

func integrationDTO(c *model.CodeIntegration) IntegrationDTO {
	cfg := json.RawMessage(c.Config)
	if len(cfg) == 0 {
		cfg = json.RawMessage("{}")
	}
	return IntegrationDTO{
		ID: c.ID, WorkspaceID: c.WorkspaceID, Provider: c.Provider, Status: c.Status,
		InstallID: c.InstallID, ExternalURL: c.ExternalURL, Config: cfg,
		CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt,
	}
}

// RepositoryDTO is the API representation of an external repository.
type RepositoryDTO struct {
	ID            string          `json:"id"`
	IntegrationID string          `json:"integration_id"`
	Provider      string          `json:"provider"`
	ExternalID    string          `json:"external_id"`
	FullName      string          `json:"full_name"`
	URL           *string         `json:"url"`
	DefaultBranch *string         `json:"default_branch"`
	ProjectID     *string         `json:"project_id"`
	Metadata      json.RawMessage `json:"metadata"`
	CreatedAt     time.Time       `json:"created_at"`
}

func repositoryDTO(r *model.ExternalRepository) RepositoryDTO {
	meta := json.RawMessage(r.Metadata)
	if len(meta) == 0 {
		meta = json.RawMessage("{}")
	}
	return RepositoryDTO{
		ID: r.ID, IntegrationID: r.IntegrationID, Provider: r.Provider, ExternalID: r.ExternalID,
		FullName: r.FullName, URL: r.URL, DefaultBranch: r.DefaultBranch, ProjectID: r.ProjectID,
		Metadata: meta, CreatedAt: r.CreatedAt,
	}
}

// StatusMappingDTO is the API representation of a status mapping.
type StatusMappingDTO struct {
	ProjectID     string `json:"project_id"`
	Provider      string `json:"provider"`
	ExternalState string `json:"external_state"`
	StatusID      string `json:"status_id"`
	StatusName    string `json:"status_name"`
}

// WebhookHealthDTO is the webhook health panel data.
type WebhookHealthDTO struct {
	Connected   bool       `json:"connected"`
	LastEvent   *time.Time `json:"last_event"`
	LastSuccess *time.Time `json:"last_success"`
	LastError   *string    `json:"last_error"`
	Received    int        `json:"received"`
	Processed   int        `json:"processed"`
	Failed      int        `json:"failed"`
}

// WebhookDeliveryDTO is the API representation of a stored webhook delivery.
type WebhookDeliveryDTO struct {
	ID                 string     `json:"id"`
	Provider           string     `json:"provider"`
	ExternalDeliveryID *string    `json:"external_delivery_id"`
	EventType          *string    `json:"event_type"`
	ReceivedAt         time.Time  `json:"received_at"`
	SignatureValid     bool       `json:"signature_valid"`
	ProcessingStatus   string     `json:"processing_status"`
	Attempts           int        `json:"attempts"`
	ErrorMessage       *string    `json:"error_message"`
	ProcessedAt        *time.Time `json:"processed_at"`
}

func webhookDeliveryDTO(d *model.WebhookDelivery) WebhookDeliveryDTO {
	return WebhookDeliveryDTO{
		ID: d.ID, Provider: d.Provider, ExternalDeliveryID: d.ExternalDeliveryID,
		EventType: d.EventType, ReceivedAt: d.ReceivedAt, SignatureValid: d.SignatureValid,
		ProcessingStatus: d.ProcessingStatus, Attempts: d.Attempts,
		ErrorMessage: d.ErrorMessage, ProcessedAt: d.ProcessedAt,
	}
}

// ConnectGitHubInput is the body for connecting GitHub.
type ConnectGitHubInput struct {
	AccessToken string `json:"access_token"`
	InstallID   string `json:"install_id"`
}

// ConnectGitLabInput is the body for connecting GitLab.
type ConnectGitLabInput struct {
	BaseURL     string `json:"base_url"`
	AccessToken string `json:"access_token"`
}

// LinkRepositoryInput is the body for linking a repository to a project.
type LinkRepositoryInput struct {
	ProjectID string `json:"project_id"`
}
