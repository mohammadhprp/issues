package project

import (
	"context"
	"regexp"
	"strings"

	"github.com/mohammadhprp/issues/internal/activity"
	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"github.com/mohammadhprp/issues/internal/rbac"
	"gorm.io/gorm"
)

// Service implements project business rules.
type Service struct {
	repo *Repository
	db   *gorm.DB
	rec  *activity.Recorder
}

// NewService builds the project service. The recorder writes activity events
// inside the same transaction as the mutation.
func NewService(repo *Repository, database *gorm.DB, rec *activity.Recorder) *Service {
	return &Service{repo: repo, db: database, rec: rec}
}

// CreateInput carries project creation fields.
type CreateInput struct {
	Name           string
	Key            string
	Description    string
	Icon           string
	LeadID         string
	ProductOwnerID string
}

// UpdateInput carries partial project updates. A nil pointer means "unchanged".
type UpdateInput struct {
	Name             *string
	Key              *string
	Description      *string
	Icon             *string
	LeadID           *string
	ProductOwnerID   *string
	ProjectManagerID *string
	Status           *string
}

// CreateStatusInput carries status creation fields.
type CreateStatusInput struct {
	Name     string
	Category string
	Color    string
	Position *int
}

// UpdateStatusInput carries partial status updates.
type UpdateStatusInput struct {
	Name       *string
	Category   *string
	Color      *string
	Position   *int
	IsDefault  *bool
	IsTerminal *bool
}

// CreateLabelInput carries label creation fields.
type CreateLabelInput struct {
	Name        string
	Color       string
	Description string
}

// List returns the live projects in a workspace.
func (s *Service) List(ctx context.Context, workspaceID string) ([]ProjectDTO, error) {
	return s.repo.ListByWorkspace(ctx, workspaceID)
}

// Get loads a project as an API DTO.
func (s *Service) Get(ctx context.Context, projectID string) (*ProjectDTO, error) {
	p, err := s.repo.Get(ctx, projectID)
	if err != nil {
		return nil, err
	}
	count, err := s.repo.IssueCount(ctx, projectID)
	if err != nil {
		return nil, err
	}
	dto := toProjectDTO(p)
	dto.IssueCount = count
	return dto, nil
}

// Create creates a project, its default workflow statuses and the creator's
// admin membership in a single transaction.
func (s *Service) Create(ctx context.Context, actorID, workspaceID string, in CreateInput) (*ProjectDTO, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Invalid("invalid_name", "Project name is required")
	}
	key, err := NormalizeProjectKey(in.Key)
	if err != nil {
		return nil, err
	}
	exists, err := s.repo.KeyExists(ctx, workspaceID, key)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, apperr.Conflict("key_taken", "That project key is already in use")
	}

	p := &model.Project{
		ID:          ids.New(),
		WorkspaceID: workspaceID,
		Name:        name,
		Key:         key,
		Description: model.StrOrNil(strings.TrimSpace(in.Description)),
		Icon:        model.StrOrNil(strings.TrimSpace(in.Icon)),
		Status:      "active",
		CreatedBy:   &actorID,
	}
	if lead := strings.TrimSpace(in.LeadID); lead != "" {
		if err := s.requireWorkspaceMember(ctx, workspaceID, lead); err != nil {
			return nil, err
		}
		p.LeadID = &lead
	}
	if po := strings.TrimSpace(in.ProductOwnerID); po != "" {
		if err := s.requireWorkspaceMember(ctx, workspaceID, po); err != nil {
			return nil, err
		}
		p.ProductOwnerID = &po
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(p).Error; err != nil {
			if db.IsUniqueViolation(err) {
				return apperr.Conflict("key_taken", "That project key is already in use")
			}
			return err
		}
		for _, spec := range DefaultStatuses() {
			st := &model.ProjectStatus{
				ID:         ids.New(),
				ProjectID:  p.ID,
				Name:       spec.Name,
				Category:   spec.Category,
				Color:      spec.Color,
				Position:   spec.Position,
				IsDefault:  spec.IsDefault,
				IsTerminal: spec.IsTerminal,
			}
			if err := tx.Create(st).Error; err != nil {
				return err
			}
		}
		member := &model.ProjectMember{ID: ids.New(), ProjectID: p.ID, UserID: actorID, Role: rbac.ProjectAdmin}
		if err := tx.Create(member).Error; err != nil {
			return err
		}
		if err := s.rec.Record(ctx, tx, activity.Event{
			WorkspaceID: workspaceID,
			ProjectID:   &p.ID,
			ActorID:     &actorID,
			EventType:   activity.EventProjectCreated,
			Metadata:    map[string]any{"key": p.Key, "name": p.Name},
		}); err != nil {
			return err
		}
		return s.rec.Record(ctx, tx, activity.Event{
			WorkspaceID: workspaceID,
			ProjectID:   &p.ID,
			ActorID:     &actorID,
			EventType:   activity.EventMemberAdded,
			Metadata:    map[string]any{"user_id": actorID, "role": rbac.ProjectAdmin},
		})
	})
	if err != nil {
		return nil, err
	}
	return s.Get(ctx, p.ID)
}

// Update applies a partial update to a project.
func (s *Service) Update(ctx context.Context, actorID, projectID string, in UpdateInput) (*ProjectDTO, error) {
	p, err := s.repo.Get(ctx, projectID)
	if err != nil {
		return nil, err
	}

	fields := map[string]any{}
	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if name == "" {
			return nil, apperr.Invalid("invalid_name", "Project name is required")
		}
		fields["name"] = name
	}
	if in.Key != nil {
		raw := strings.TrimSpace(*in.Key)
		if raw == "" {
			return nil, apperr.Invalid("invalid_key", "Project key is required")
		}
		key, err := NormalizeProjectKey(raw)
		if err != nil {
			return nil, err
		}
		if key != p.Key {
			exists, err := s.repo.KeyExists(ctx, p.WorkspaceID, key)
			if err != nil {
				return nil, err
			}
			if exists {
				return nil, apperr.Conflict("key_taken", "That project key is already in use")
			}
		}
		fields["key"] = key
	}
	if in.Description != nil {
		fields["description"] = nilIfEmpty(*in.Description)
	}
	if in.Icon != nil {
		fields["icon"] = nilIfEmpty(*in.Icon)
	}
	if in.LeadID != nil {
		v, err := s.memberIDOrNil(ctx, p.WorkspaceID, *in.LeadID)
		if err != nil {
			return nil, err
		}
		fields["lead_id"] = v
	}
	if in.ProductOwnerID != nil {
		v, err := s.memberIDOrNil(ctx, p.WorkspaceID, *in.ProductOwnerID)
		if err != nil {
			return nil, err
		}
		fields["product_owner_id"] = v
	}
	if in.ProjectManagerID != nil {
		v, err := s.memberIDOrNil(ctx, p.WorkspaceID, *in.ProjectManagerID)
		if err != nil {
			return nil, err
		}
		fields["project_manager_id"] = v
	}
	if in.Status != nil {
		status := strings.TrimSpace(*in.Status)
		if status == "" {
			return nil, apperr.Invalid("invalid_status", "Project status is required")
		}
		fields["status"] = status
	}

	if len(fields) == 0 {
		return s.Get(ctx, projectID)
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Model(&model.Project{}).Where("id = ? AND deleted_at IS NULL", projectID).Updates(fields)
		if res.Error != nil {
			if db.IsUniqueViolation(res.Error) {
				return apperr.Conflict("key_taken", "That project key is already in use")
			}
			return res.Error
		}
		if res.RowsAffected == 0 {
			return apperr.NotFound("project_not_found", "Project not found")
		}
		return s.rec.Record(ctx, tx, activity.Event{
			WorkspaceID: p.WorkspaceID,
			ProjectID:   &projectID,
			ActorID:     &actorID,
			EventType:   activity.EventProjectUpdated,
			Metadata:    map[string]any{"fields": fieldKeys(fields)},
		})
	})
	if err != nil {
		return nil, err
	}
	return s.Get(ctx, projectID)
}

// Delete soft-deletes a project.
func (s *Service) Delete(ctx context.Context, actorID, projectID string) error {
	p, err := s.repo.Get(ctx, projectID)
	if err != nil {
		return err
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Model(&model.Project{}).Where("id = ? AND deleted_at IS NULL", projectID).
			Update("deleted_at", gorm.Expr("now()"))
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return apperr.NotFound("project_not_found", "Project not found")
		}
		return s.rec.Record(ctx, tx, activity.Event{
			WorkspaceID: p.WorkspaceID,
			ProjectID:   &projectID,
			ActorID:     &actorID,
			EventType:   activity.EventProjectUpdated,
			Metadata:    map[string]any{"deleted": true},
		})
	})
}

// ListStatuses returns a project's workflow statuses as API DTOs.
func (s *Service) ListStatuses(ctx context.Context, projectID string) ([]StatusDTO, error) {
	rows, err := s.repo.ListStatuses(ctx, projectID)
	if err != nil {
		return nil, err
	}
	out := make([]StatusDTO, 0, len(rows))
	for _, r := range rows {
		out = append(out, toStatusDTO(r))
	}
	return out, nil
}

// GetProjectStatuses returns the raw workflow statuses for a project. Other
// domains (issues, board, reports) use this to resolve status categories.
func (s *Service) GetProjectStatuses(ctx context.Context, projectID string) ([]model.ProjectStatus, error) {
	return s.repo.ListStatuses(ctx, projectID)
}

// CreateStatus adds a workflow status to a project.
func (s *Service) CreateStatus(ctx context.Context, projectID string, in CreateStatusInput) (*StatusDTO, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Invalid("invalid_name", "Status name is required")
	}
	category := strings.TrimSpace(in.Category)
	if !ValidCategory(category) {
		return nil, apperr.Invalid("invalid_category", "Unknown status category")
	}
	color := strings.TrimSpace(in.Color)
	if color == "" {
		color = "gray"
	}
	terminal := TerminalCapable(category)
	if terminal {
		exists, err := s.repo.TerminalExists(ctx, projectID, category, "")
		if err != nil {
			return nil, err
		}
		if exists {
			return nil, apperr.Conflict("terminal_status_exists", "This category already has a terminal status")
		}
	}
	position := 0
	if in.Position != nil {
		position = *in.Position
	} else {
		next, err := s.repo.NextStatusPosition(ctx, projectID)
		if err != nil {
			return nil, err
		}
		position = next
	}

	st := &model.ProjectStatus{
		ID:         ids.New(),
		ProjectID:  projectID,
		Name:       name,
		Category:   category,
		Color:      color,
		Position:   position,
		IsTerminal: terminal,
	}
	if err := s.repo.CreateStatus(ctx, st); err != nil {
		return nil, err
	}
	dto := toStatusDTO(*st)
	return &dto, nil
}

// UpdateStatus applies a partial update to a workflow status.
func (s *Service) UpdateStatus(ctx context.Context, projectID, statusID string, in UpdateStatusInput) (*StatusDTO, error) {
	st, err := s.repo.GetStatus(ctx, projectID, statusID)
	if err != nil {
		return nil, err
	}

	fields := map[string]any{}
	category := st.Category
	if in.Category != nil {
		category = strings.TrimSpace(*in.Category)
		if !ValidCategory(category) {
			return nil, apperr.Invalid("invalid_category", "Unknown status category")
		}
		fields["category"] = category
	}
	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if name == "" {
			return nil, apperr.Invalid("invalid_name", "Status name is required")
		}
		fields["name"] = name
	}
	if in.Color != nil {
		color := strings.TrimSpace(*in.Color)
		if color == "" {
			color = "gray"
		}
		fields["color"] = color
	}
	if in.Position != nil {
		fields["position"] = *in.Position
	}
	if in.IsDefault != nil {
		fields["is_default"] = *in.IsDefault
	}

	// Terminal state derives from the category unless explicitly overridden, and
	// at most one terminal status may exist per category.
	if in.Category != nil || in.IsTerminal != nil {
		terminal := st.IsTerminal
		if in.Category != nil {
			terminal = TerminalCapable(category)
		}
		if in.IsTerminal != nil {
			terminal = *in.IsTerminal && TerminalCapable(category)
		}
		if terminal {
			exists, err := s.repo.TerminalExists(ctx, projectID, category, statusID)
			if err != nil {
				return nil, err
			}
			if exists {
				return nil, apperr.Conflict("terminal_status_exists", "This category already has a terminal status")
			}
		}
		fields["is_terminal"] = terminal
	}

	if len(fields) == 0 {
		dto := toStatusDTO(*st)
		return &dto, nil
	}
	if err := s.repo.UpdateStatus(ctx, projectID, statusID, fields); err != nil {
		return nil, err
	}
	updated, err := s.repo.GetStatus(ctx, projectID, statusID)
	if err != nil {
		return nil, err
	}
	dto := toStatusDTO(*updated)
	return &dto, nil
}

// OrderStatuses returns rows reordered to match orderedIDs. orderedIDs must be
// a permutation of the existing status ids: every id known, present exactly
// once, and none missing. It returns a 400 invalid_status error otherwise so a
// reorder can never add, drop or duplicate a workflow column.
func OrderStatuses(rows []model.ProjectStatus, orderedIDs []string) ([]model.ProjectStatus, error) {
	if len(orderedIDs) != len(rows) {
		return nil, apperr.Invalid("invalid_status", "status_ids must include every status exactly once")
	}
	byID := make(map[string]model.ProjectStatus, len(rows))
	for _, row := range rows {
		byID[row.ID] = row
	}
	seen := make(map[string]bool, len(orderedIDs))
	out := make([]model.ProjectStatus, 0, len(orderedIDs))
	for _, id := range orderedIDs {
		row, ok := byID[id]
		if !ok || seen[id] {
			return nil, apperr.Invalid("invalid_status", "status_ids must include every status exactly once")
		}
		seen[id] = true
		out = append(out, row)
	}
	return out, nil
}

// ReorderStatuses atomically rewrites a project's workflow positions so they
// follow orderedIDs. Validation and the position updates run in one
// transaction; positions become each status's index in orderedIDs.
func (s *Service) ReorderStatuses(ctx context.Context, projectID string, orderedIDs []string) ([]StatusDTO, error) {
	var out []StatusDTO
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var rows []model.ProjectStatus
		if err := tx.Where("project_id = ?", projectID).Find(&rows).Error; err != nil {
			return err
		}
		ordered, err := OrderStatuses(rows, orderedIDs)
		if err != nil {
			return err
		}
		for i := range ordered {
			if err := tx.Model(&model.ProjectStatus{}).
				Where("id = ? AND project_id = ?", ordered[i].ID, projectID).
				Update("position", i).Error; err != nil {
				return err
			}
		}
		out = make([]StatusDTO, 0, len(ordered))
		for i := range ordered {
			ordered[i].Position = i
			out = append(out, toStatusDTO(ordered[i]))
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return out, nil
}

// ListLabels returns a project's labels.
func (s *Service) ListLabels(ctx context.Context, projectID string) ([]LabelDTO, error) {
	return s.repo.ListLabels(ctx, projectID)
}

// CreateLabel adds a label to a project.
func (s *Service) CreateLabel(ctx context.Context, projectID string, in CreateLabelInput) (*LabelDTO, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Invalid("invalid_name", "Label name is required")
	}
	exists, err := s.repo.LabelNameExists(ctx, projectID, name)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, apperr.Conflict("label_exists", "A label with that name already exists")
	}
	color := strings.TrimSpace(in.Color)
	if color == "" {
		color = "gray"
	}
	l := &model.ProjectLabel{
		ID:          ids.New(),
		ProjectID:   projectID,
		Name:        name,
		Color:       color,
		Description: model.StrOrNil(strings.TrimSpace(in.Description)),
	}
	if err := s.repo.CreateLabel(ctx, l); err != nil {
		if db.IsUniqueViolation(err) {
			return nil, apperr.Conflict("label_exists", "A label with that name already exists")
		}
		return nil, err
	}
	dto := toLabelDTO(*l)
	return &dto, nil
}

// ListMembers lists a project's members.
func (s *Service) ListMembers(ctx context.Context, projectID string) ([]ProjectMemberDTO, error) {
	return s.repo.ListMembers(ctx, projectID)
}

// AddMember adds a workspace member to a project with a project role.
func (s *Service) AddMember(ctx context.Context, actorID, projectID, userID, role string) (*ProjectMemberDTO, error) {
	p, err := s.repo.Get(ctx, projectID)
	if err != nil {
		return nil, err
	}
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, apperr.Invalid("invalid_user", "user_id is required")
	}
	role = strings.TrimSpace(role)
	if role == "" {
		role = rbac.ProjectMember
	}
	if !ValidProjectRole(role) {
		return nil, apperr.Invalid("invalid_role", "Role must be admin, manager, product_owner or member")
	}
	if err := s.requireWorkspaceMember(ctx, p.WorkspaceID, userID); err != nil {
		return nil, err
	}

	m := &model.ProjectMember{ID: ids.New(), ProjectID: projectID, UserID: userID, Role: role}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(m).Error; err != nil {
			if db.IsUniqueViolation(err) {
				return apperr.Conflict("already_member", "User is already a project member")
			}
			return err
		}
		return s.rec.Record(ctx, tx, activity.Event{
			WorkspaceID: p.WorkspaceID,
			ProjectID:   &projectID,
			ActorID:     &actorID,
			EventType:   activity.EventMemberAdded,
			Metadata:    map[string]any{"user_id": userID, "role": role},
		})
	})
	if err != nil {
		return nil, err
	}
	return s.repo.MemberByID(ctx, projectID, m.ID)
}

func (s *Service) requireWorkspaceMember(ctx context.Context, workspaceID, userID string) error {
	ok, err := s.repo.IsWorkspaceMember(ctx, workspaceID, userID)
	if err != nil {
		return err
	}
	if !ok {
		return apperr.Invalid("invalid_user", "User must be a workspace member")
	}
	return nil
}

// memberIDOrNil validates an optional user reference and returns nil for "".
func (s *Service) memberIDOrNil(ctx context.Context, workspaceID, raw string) (any, error) {
	id := strings.TrimSpace(raw)
	if id == "" {
		return nil, nil
	}
	if err := s.requireWorkspaceMember(ctx, workspaceID, id); err != nil {
		return nil, err
	}
	return id, nil
}

func toProjectDTO(p *model.Project) *ProjectDTO {
	return &ProjectDTO{
		ID:               p.ID,
		WorkspaceID:      p.WorkspaceID,
		Name:             p.Name,
		Key:              p.Key,
		Description:      p.Description,
		Icon:             p.Icon,
		LeadID:           p.LeadID,
		ProductOwnerID:   p.ProductOwnerID,
		ProjectManagerID: p.ProjectManagerID,
		Status:           p.Status,
		CreatedAt:        p.CreatedAt,
		UpdatedAt:        p.UpdatedAt,
	}
}

func toStatusDTO(st model.ProjectStatus) StatusDTO {
	return StatusDTO{
		ID:         st.ID,
		ProjectID:  st.ProjectID,
		Name:       st.Name,
		Category:   st.Category,
		Color:      st.Color,
		Position:   st.Position,
		IsDefault:  st.IsDefault,
		IsTerminal: st.IsTerminal,
	}
}

func toLabelDTO(l model.ProjectLabel) LabelDTO {
	return LabelDTO{
		ID:          l.ID,
		ProjectID:   l.ProjectID,
		Name:        l.Name,
		Color:       l.Color,
		Description: l.Description,
	}
}

func fieldKeys(fields map[string]any) []string {
	keys := make([]string, 0, len(fields))
	for k := range fields {
		keys = append(keys, k)
	}
	return keys
}

func nilIfEmpty(s string) any {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	return s
}

// StatusSpec describes one default workflow status.
type StatusSpec struct {
	Name       string
	Category   string
	Color      string
	Position   int
	IsDefault  bool
	IsTerminal bool
}

// DefaultStatuses returns the workflow statuses every new project starts with.
// Done is the only terminal status; Backlog is the default landing status.
func DefaultStatuses() []StatusSpec {
	return []StatusSpec{
		{Name: "Backlog", Category: "backlog", Color: "gray", Position: 0, IsDefault: true},
		{Name: "Todo", Category: "todo", Color: "blue", Position: 1},
		{Name: "In Progress", Category: "in_progress", Color: "yellow", Position: 2},
		{Name: "In Review", Category: "review", Color: "purple", Position: 3},
		{Name: "Done", Category: "done", Color: "green", Position: 4, IsTerminal: true},
	}
}

var projectKeyRe = regexp.MustCompile(`^[A-Z0-9]{2,10}$`)

// NormalizeProjectKey trims and uppercases a project key, then validates that it
// is 2-10 uppercase alphanumeric characters.
func NormalizeProjectKey(raw string) (string, error) {
	key := strings.ToUpper(strings.TrimSpace(raw))
	if key == "" {
		return "", apperr.Invalid("invalid_key", "Project key is required")
	}
	if !projectKeyRe.MatchString(key) {
		return "", apperr.Invalid("invalid_key", "Project key must be 2-10 letters or digits")
	}
	return key, nil
}

var validCategories = map[string]bool{
	"backlog":     true,
	"todo":        true,
	"in_progress": true,
	"review":      true,
	"done":        true,
	"canceled":    true,
}

// ValidCategory reports whether c is a known status category.
func ValidCategory(c string) bool { return validCategories[c] }

// TerminalCapable reports whether a category may hold a terminal status.
func TerminalCapable(category string) bool {
	return category == "done" || category == "canceled"
}

// ValidProjectRole reports whether role is a known project role.
func ValidProjectRole(role string) bool {
	switch role {
	case rbac.ProjectAdmin, rbac.ProjectManager, rbac.ProjectProductOwner, rbac.ProjectMember:
		return true
	default:
		return false
	}
}
