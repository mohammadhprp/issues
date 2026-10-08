package model

import (
	"time"

	"gorm.io/datatypes"
)

// CodeIntegration is a workspace-level GitHub/GitLab integration.
type CodeIntegration struct {
	Base
	WorkspaceID string         `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	Provider    string         `gorm:"column:provider;not null" json:"provider"`
	Status      string         `gorm:"column:status;not null;default:connected" json:"status"`
	InstallID   *string        `gorm:"column:install_id" json:"install_id"`
	ExternalURL *string        `gorm:"column:external_url" json:"external_url"`
	Config      datatypes.JSON `gorm:"column:config;type:jsonb;not null;default:'{}'::jsonb" json:"config"`
	SecretsEnc  []byte         `gorm:"column:secrets_enc" json:"-"`
	CreatedBy   *string        `gorm:"column:created_by;type:uuid" json:"created_by"`
}

// TableName pins the table name.
func (CodeIntegration) TableName() string { return "code_integrations" }

// ExternalRepository is a repository/project discovered from a provider.
type ExternalRepository struct {
	Base
	WorkspaceID   string         `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	IntegrationID string         `gorm:"column:integration_id;type:uuid;not null" json:"integration_id"`
	Provider      string         `gorm:"column:provider;not null" json:"provider"`
	ExternalID    string         `gorm:"column:external_id;not null" json:"external_id"`
	FullName      string         `gorm:"column:full_name;not null" json:"full_name"`
	URL           *string        `gorm:"column:url" json:"url"`
	DefaultBranch *string        `gorm:"column:default_branch" json:"default_branch"`
	ProjectID     *string        `gorm:"column:project_id;type:uuid" json:"project_id"`
	Metadata      datatypes.JSON `gorm:"column:metadata;type:jsonb;not null;default:'{}'::jsonb" json:"metadata"`
}

// TableName pins the table name.
func (ExternalRepository) TableName() string { return "external_repositories" }

// ExternalCodeItem is a normalized PR (GitHub) or MR (GitLab).
type ExternalCodeItem struct {
	Base
	RepositoryID string         `gorm:"column:repository_id;type:uuid;not null" json:"repository_id"`
	Provider     string         `gorm:"column:provider;not null" json:"provider"`
	ExternalID   string         `gorm:"column:external_id;not null" json:"external_id"`
	Number       int            `gorm:"column:number;not null" json:"number"`
	Kind         string         `gorm:"column:kind;not null" json:"kind"`
	State        string         `gorm:"column:state;not null" json:"state"`
	IsDraft      bool           `gorm:"column:is_draft;not null;default:false" json:"is_draft"`
	Title        string         `gorm:"column:title;not null" json:"title"`
	URL          *string        `gorm:"column:url" json:"url"`
	AuthorName   *string        `gorm:"column:author_name" json:"author_name"`
	AuthorAvatar *string        `gorm:"column:author_avatar" json:"author_avatar"`
	SourceBranch *string        `gorm:"column:source_branch" json:"source_branch"`
	BaseBranch   *string        `gorm:"column:base_branch" json:"base_branch"`
	OpenedAt     *time.Time     `gorm:"column:opened_at" json:"opened_at"`
	UpdatedAt    *time.Time     `gorm:"column:updated_at" json:"updated_at"`
	MergedAt     *time.Time     `gorm:"column:merged_at" json:"merged_at"`
	ClosedAt     *time.Time     `gorm:"column:closed_at" json:"closed_at"`
	RawPayload   datatypes.JSON `gorm:"column:raw_payload;type:jsonb;not null;default:'{}'::jsonb" json:"-"`
}

// TableName pins the table name.
func (ExternalCodeItem) TableName() string { return "external_code_items" }

// IssueCodeLink links an issue to an external code item.
type IssueCodeLink struct {
	Base
	IssueID            string `gorm:"column:issue_id;type:uuid;not null" json:"issue_id"`
	ExternalCodeItemID string `gorm:"column:external_code_item_id;type:uuid;not null" json:"external_code_item_id"`
}

// TableName pins the table name.
func (IssueCodeLink) TableName() string { return "issue_code_links" }

// ExternalCodeEvent is an append-only history entry for a code item.
type ExternalCodeEvent struct {
	Base
	ExternalCodeItemID string         `gorm:"column:external_code_item_id;type:uuid;not null" json:"external_code_item_id"`
	EventType          string         `gorm:"column:event_type;not null" json:"event_type"`
	Payload            datatypes.JSON `gorm:"column:payload;type:jsonb;not null;default:'{}'::jsonb" json:"payload"`
}

// TableName pins the table name.
func (ExternalCodeEvent) TableName() string { return "external_code_events" }

// WebhookDelivery persists every inbound webhook for debugging and replay.
type WebhookDelivery struct {
	Base
	Provider           string         `gorm:"column:provider;not null" json:"provider"`
	ExternalDeliveryID *string        `gorm:"column:external_delivery_id" json:"external_delivery_id"`
	EventType          *string        `gorm:"column:event_type" json:"event_type"`
	ReceivedAt         time.Time      `gorm:"column:received_at" json:"received_at"`
	SignatureValid     bool           `gorm:"column:signature_valid;not null;default:false" json:"signature_valid"`
	ProcessingStatus   string         `gorm:"column:processing_status;not null;default:received" json:"processing_status"`
	Attempts           int            `gorm:"column:attempts;not null;default:0" json:"attempts"`
	PayloadJSON        datatypes.JSON `gorm:"column:payload_json;type:jsonb;not null;default:'{}'::jsonb" json:"payload_json"`
	ErrorMessage       *string        `gorm:"column:error_message" json:"error_message"`
	ProcessedAt        *time.Time     `gorm:"column:processed_at" json:"processed_at"`
}

// TableName pins the table name.
func (WebhookDelivery) TableName() string { return "webhook_deliveries" }

// IntegrationStatusMapping maps an external code state to a project status.
type IntegrationStatusMapping struct {
	Base
	ProjectID     string `gorm:"column:project_id;type:uuid;not null" json:"project_id"`
	Provider      string `gorm:"column:provider;not null" json:"provider"`
	ExternalState string `gorm:"column:external_state;not null" json:"external_state"`
	StatusID      string `gorm:"column:status_id;type:uuid;not null" json:"status_id"`
}

// TableName pins the table name.
func (IntegrationStatusMapping) TableName() string { return "integration_status_mappings" }
