package integration

import (
	"context"
	"errors"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository is the GORM persistence layer for code integrations.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the integration repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// ---------------------------------------------------------------- integrations

// ListIntegrations lists a workspace's code integrations.
func (r *Repository) ListIntegrations(ctx context.Context, workspaceID string) ([]model.CodeIntegration, error) {
	var out []model.CodeIntegration
	err := r.db.WithContext(ctx).Where("workspace_id = ?", workspaceID).
		Order("provider").Find(&out).Error
	return out, err
}

// ListIntegrationsByProvider lists every integration for a provider across
// workspaces (used to authorize delivery replay).
func (r *Repository) ListIntegrationsByProvider(ctx context.Context, provider string) ([]model.CodeIntegration, error) {
	var out []model.CodeIntegration
	err := r.db.WithContext(ctx).Where("provider = ?", provider).
		Order("workspace_id").Find(&out).Error
	return out, err
}

// GetIntegration loads a workspace integration for a provider.
func (r *Repository) GetIntegration(ctx context.Context, workspaceID, provider string) (*model.CodeIntegration, error) {
	var c model.CodeIntegration
	err := r.db.WithContext(ctx).
		Where("workspace_id = ? AND provider = ?", workspaceID, provider).Take(&c).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("integration_not_found", "Integration not found")
	}
	return &c, err
}

// GetIntegrationByID loads an integration by id.
func (r *Repository) GetIntegrationByID(ctx context.Context, id string) (*model.CodeIntegration, error) {
	var c model.CodeIntegration
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&c).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("integration_not_found", "Integration not found")
	}
	return &c, err
}

// UpsertIntegration inserts or updates a workspace integration.
func (r *Repository) UpsertIntegration(ctx context.Context, c *model.CodeIntegration) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "workspace_id"}, {Name: "provider"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"status", "install_id", "external_url", "config", "secrets_enc", "updated_at",
		}),
	}).Create(c).Error
}

// ---------------------------------------------------------------- repositories

// ListRepositories lists repositories discovered for an integration.
func (r *Repository) ListRepositories(ctx context.Context, integrationID string) ([]model.ExternalRepository, error) {
	var out []model.ExternalRepository
	err := r.db.WithContext(ctx).Where("integration_id = ?", integrationID).
		Order("full_name").Find(&out).Error
	return out, err
}

// GetRepository loads a repository by id.
func (r *Repository) GetRepository(ctx context.Context, id string) (*model.ExternalRepository, error) {
	var repo model.ExternalRepository
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&repo).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("repository_not_found", "Repository not found")
	}
	return &repo, err
}

// GetRepositoryByExternal loads a repository by provider external id.
func (r *Repository) GetRepositoryByExternal(ctx context.Context, provider, externalID string) (*model.ExternalRepository, error) {
	var repo model.ExternalRepository
	err := r.db.WithContext(ctx).
		Where("provider = ? AND external_id = ?", provider, externalID).Take(&repo).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &repo, err
}

// UpsertRepository inserts or refreshes discovered repository metadata. The
// project link is never overwritten on rediscovery.
func (r *Repository) UpsertRepository(ctx context.Context, repo *model.ExternalRepository) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "provider"}, {Name: "external_id"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"workspace_id", "integration_id", "full_name", "url", "default_branch",
			"metadata", "updated_at",
		}),
	}).Create(repo).Error
}

// LinkRepository sets (or clears) the project a repository is linked to.
func (r *Repository) LinkRepository(ctx context.Context, repoID, projectID *string) error {
	res := r.db.WithContext(ctx).Model(&model.ExternalRepository{}).
		Where("id = ?", *repoID).Update("project_id", projectID)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("repository_not_found", "Repository not found")
	}
	return nil
}

// ProjectInWorkspace reports whether a project belongs to a workspace.
func (r *Repository) ProjectInWorkspace(ctx context.Context, projectID, workspaceID string) (bool, error) {
	var exists bool
	err := r.db.WithContext(ctx).Raw(
		`SELECT EXISTS(SELECT 1 FROM projects WHERE id = ? AND workspace_id = ? AND deleted_at IS NULL)`,
		projectID, workspaceID).Scan(&exists).Error
	return exists, err
}

// ---------------------------------------------------------------- status map --

// StatusByCategory returns the first project status in a category.
func (r *Repository) StatusByCategory(ctx context.Context, projectID, category string) (*model.ProjectStatus, error) {
	var s model.ProjectStatus
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND category = ?", projectID, category).
		Order("position, name").Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &s, err
}

// GetStatus loads a status by id.
func (r *Repository) GetStatus(ctx context.Context, id string) (*model.ProjectStatus, error) {
	var s model.ProjectStatus
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("status_not_found", "Status not found")
	}
	return &s, err
}

// ListStatusMappings lists a project's mappings for a provider.
func (r *Repository) ListStatusMappings(ctx context.Context, projectID, provider string) ([]StatusMappingDTO, error) {
	var out []StatusMappingDTO
	err := r.db.WithContext(ctx).Raw(`
		SELECT m.project_id, m.provider, m.external_state, m.status_id, s.name AS status_name
		  FROM integration_status_mappings m
		  JOIN project_statuses s ON s.id = m.status_id
		 WHERE m.project_id = ? AND m.provider = ?
		 ORDER BY m.external_state`, projectID, provider).Scan(&out).Error
	return out, err
}

// GetMapping loads one mapping by external state.
func (r *Repository) GetMapping(ctx context.Context, projectID, provider, externalState string) (*model.IntegrationStatusMapping, error) {
	var m model.IntegrationStatusMapping
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND provider = ? AND external_state = ?", projectID, provider, externalState).
		Take(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &m, err
}

// UpsertStatusMapping inserts or updates a status mapping.
func (r *Repository) UpsertStatusMapping(ctx context.Context, m *model.IntegrationStatusMapping) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "project_id"}, {Name: "provider"}, {Name: "external_state"}},
		DoUpdates: clause.AssignmentColumns([]string{"status_id", "updated_at"}),
	}).Create(m).Error
}

// ---------------------------------------------------------------- code items --

// UpsertCodeItem inserts or refreshes a normalized PR/MR and returns its id.
// Raw SQL is used so the id is returned on conflict.
func (r *Repository) UpsertCodeItem(ctx context.Context, item *model.ExternalCodeItem) (string, error) {
	if item.ID == "" {
		item.ID = ids.New()
	}
	var id string
	err := r.db.WithContext(ctx).Raw(`
		INSERT INTO external_code_items
			(id, repository_id, provider, external_id, number, kind, state, is_draft, title, url,
			 author_name, author_avatar, source_branch, base_branch, opened_at, updated_at,
			 merged_at, closed_at, raw_payload)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
		ON CONFLICT (provider, repository_id, external_id)
		DO UPDATE SET
			number = EXCLUDED.number, kind = EXCLUDED.kind, state = EXCLUDED.state,
			is_draft = EXCLUDED.is_draft, title = EXCLUDED.title, url = EXCLUDED.url,
			author_name = EXCLUDED.author_name, author_avatar = EXCLUDED.author_avatar,
			source_branch = EXCLUDED.source_branch, base_branch = EXCLUDED.base_branch,
			opened_at = EXCLUDED.opened_at, updated_at = EXCLUDED.updated_at,
			merged_at = EXCLUDED.merged_at, closed_at = EXCLUDED.closed_at,
			raw_payload = EXCLUDED.raw_payload
		RETURNING id`,
		item.ID, item.RepositoryID, item.Provider, item.ExternalID, item.Number, item.Kind,
		item.State, item.IsDraft, item.Title, item.URL, item.AuthorName, item.AuthorAvatar,
		item.SourceBranch, item.BaseBranch, item.OpenedAt, item.UpdatedAt, item.MergedAt,
		item.ClosedAt, item.RawPayload).Scan(&id).Error
	if err != nil {
		return "", err
	}
	return id, nil
}

// GetCodeItem loads a code item by id.
func (r *Repository) GetCodeItem(ctx context.Context, id string) (*model.ExternalCodeItem, error) {
	var item model.ExternalCodeItem
	err := r.db.WithContext(ctx).Table("external_code_items").Where("id = ?", id).Take(&item).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("code_item_not_found", "Code item not found")
	}
	return &item, err
}

// CreateCodeEvent appends a code item history entry.
func (r *Repository) CreateCodeEvent(ctx context.Context, e *model.ExternalCodeEvent) error {
	return r.db.WithContext(ctx).Create(e).Error
}

// LinkIssueCode links an issue to a code item, reporting whether a new link was
// created (idempotent).
func (r *Repository) LinkIssueCode(ctx context.Context, tx *gorm.DB, issueID, itemID string) (bool, error) {
	res := tx.WithContext(ctx).Exec(`
		INSERT INTO issue_code_links (id, issue_id, external_code_item_id)
		VALUES (?, ?, ?)
		ON CONFLICT (issue_id, external_code_item_id) DO NOTHING`,
		ids.New(), issueID, itemID)
	if res.Error != nil {
		return false, res.Error
	}
	return res.RowsAffected > 0, nil
}

// FindIssuesByKeys loads live issues for a set of canonical issue keys.
func (r *Repository) FindIssuesByKeys(ctx context.Context, keys []string) ([]model.Issue, error) {
	if len(keys) == 0 {
		return nil, nil
	}
	var out []model.Issue
	err := r.db.WithContext(ctx).Where("key IN ? AND deleted_at IS NULL", keys).Find(&out).Error
	return out, err
}

// UpdateIssue applies a partial issue update inside a transaction.
func (r *Repository) UpdateIssue(ctx context.Context, tx *gorm.DB, id string, fields map[string]any) error {
	return tx.WithContext(ctx).Model(&model.Issue{}).Where("id = ?", id).Updates(fields).Error
}

// ---------------------------------------------------------------- webhooks ----

// CreateWebhookDelivery persists an inbound delivery.
func (r *Repository) CreateWebhookDelivery(ctx context.Context, d *model.WebhookDelivery) error {
	return r.db.WithContext(ctx).Create(d).Error
}

// GetWebhookDelivery loads a delivery by id.
func (r *Repository) GetWebhookDelivery(ctx context.Context, id string) (*model.WebhookDelivery, error) {
	var d model.WebhookDelivery
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&d).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("delivery_not_found", "Webhook delivery not found")
	}
	return &d, err
}

// FindWebhookDelivery finds a delivery by provider and external delivery id.
func (r *Repository) FindWebhookDelivery(ctx context.Context, provider, externalID string) (*model.WebhookDelivery, error) {
	var d model.WebhookDelivery
	err := r.db.WithContext(ctx).
		Where("provider = ? AND external_delivery_id = ?", provider, externalID).Take(&d).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &d, err
}

// UpdateWebhookDelivery applies a partial delivery update.
func (r *Repository) UpdateWebhookDelivery(ctx context.Context, id string, fields map[string]any) error {
	return r.db.WithContext(ctx).Model(&model.WebhookDelivery{}).Where("id = ?", id).Updates(fields).Error
}

// ListWebhookDeliveries lists recent deliveries for a provider.
func (r *Repository) ListWebhookDeliveries(ctx context.Context, provider string, limit int) ([]model.WebhookDelivery, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var out []model.WebhookDelivery
	err := r.db.WithContext(ctx).Where("provider = ?", provider).
		Order("received_at DESC").Limit(limit).Find(&out).Error
	return out, err
}

type webhookHealthRow struct {
	Received    int        `gorm:"column:received"`
	Processed   int        `gorm:"column:processed"`
	Failed      int        `gorm:"column:failed"`
	LastEvent   *time.Time `gorm:"column:last_event"`
	LastSuccess *time.Time `gorm:"column:last_success"`
	LastError   *string    `gorm:"column:last_error"`
}

// WebhookHealth aggregates delivery stats for a provider. Deliveries are not
// attributed to a specific workspace or integration in the schema, so the health
// panel is provider-scoped.
func (r *Repository) WebhookHealth(ctx context.Context, provider string) (*webhookHealthRow, error) {
	var row webhookHealthRow
	err := r.db.WithContext(ctx).Raw(`
		SELECT
			COUNT(*) AS received,
			COUNT(*) FILTER (WHERE processing_status = 'processed') AS processed,
			COUNT(*) FILTER (WHERE processing_status = 'failed') AS failed,
			MAX(received_at) AS last_event,
			MAX(processed_at) FILTER (WHERE processing_status = 'processed') AS last_success,
			(SELECT error_message FROM webhook_deliveries
			  WHERE provider = ? AND error_message IS NOT NULL
			  ORDER BY received_at DESC LIMIT 1) AS last_error
		  FROM webhook_deliveries
		 WHERE provider = ?`, provider, provider).Scan(&row).Error
	return &row, err
}
