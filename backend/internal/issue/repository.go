package issue

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository is the GORM persistence layer for issues and their relations.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the issue repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// issueColumns lists every summary column; description columns are deliberately
// excluded so list and board queries never fetch full descriptions.
const issueColumns = "id, workspace_id, project_id, number, key, title, type, status_id, " +
	"priority, assignee_id, reporter_id, sprint_id, epic_id, parent_id, story_points, " +
	"estimate, start_date, due_date, environment, position, in_backlog, completed_at, " +
	"created_at, updated_at"

// ---------------------------------------------------------------- projects ---

// GetProject loads a live project.
func (r *Repository) GetProject(ctx context.Context, id string) (*model.Project, error) {
	var p model.Project
	err := r.db.WithContext(ctx).Where("id = ? AND deleted_at IS NULL", id).Take(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("project_not_found", "Project not found")
	}
	return &p, err
}

// ---------------------------------------------------------------- statuses ---

// GetStatus loads a workflow status.
func (r *Repository) GetStatus(ctx context.Context, id string) (*model.ProjectStatus, error) {
	var s model.ProjectStatus
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("status_not_found", "Status not found")
	}
	return &s, err
}

// DefaultStatus returns the project's default (or first) status.
func (r *Repository) DefaultStatus(ctx context.Context, projectID string) (*model.ProjectStatus, error) {
	var s model.ProjectStatus
	err := r.db.WithContext(ctx).
		Where("project_id = ?", projectID).
		Order("is_default DESC, position ASC").Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.Invalid("no_status", "Project has no workflow statuses configured")
	}
	return &s, err
}

// ListStatuses returns a project's workflow columns in board order.
func (r *Repository) ListStatuses(ctx context.Context, projectID string) ([]model.ProjectStatus, error) {
	out := []model.ProjectStatus{}
	err := r.db.WithContext(ctx).Where("project_id = ?", projectID).
		Order("position ASC").Find(&out).Error
	return out, err
}

// StatusesByIDs batch-loads statuses.
func (r *Repository) StatusesByIDs(ctx context.Context, statusIDs []string) (map[string]model.ProjectStatus, error) {
	out := map[string]model.ProjectStatus{}
	if len(statusIDs) == 0 {
		return out, nil
	}
	var rows []model.ProjectStatus
	if err := r.db.WithContext(ctx).Where("id IN ?", statusIDs).Find(&rows).Error; err != nil {
		return nil, err
	}
	for _, s := range rows {
		out[s.ID] = s
	}
	return out, nil
}

// ---------------------------------------------------------------- issues -----

// NextIssueNumber atomically increments the per-project issue counter. It never
// derives the number from MAX(number).
func (r *Repository) NextIssueNumber(ctx context.Context, tx *gorm.DB, projectID string) (int64, error) {
	var n int64
	err := tx.WithContext(ctx).Raw(`
		INSERT INTO project_issue_counters (project_id, last_number) VALUES (?, 1)
		ON CONFLICT (project_id)
		DO UPDATE SET last_number = project_issue_counters.last_number + 1
		RETURNING last_number`, projectID).Scan(&n).Error
	return n, err
}

// CreateIssue inserts an issue inside the caller's transaction.
func (r *Repository) CreateIssue(ctx context.Context, tx *gorm.DB, i *model.Issue) error {
	return tx.WithContext(ctx).Create(i).Error
}

// GetIssue loads an issue by id, including description fields.
func (r *Repository) GetIssue(ctx context.Context, id string) (*model.Issue, error) {
	var i model.Issue
	err := r.db.WithContext(ctx).Where("id = ? AND deleted_at IS NULL", id).Take(&i).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("issue_not_found", "Issue not found")
	}
	return &i, err
}

// GetIssueByRef resolves an issue by UUID or by issue key (ENG-123).
func (r *Repository) GetIssueByRef(ctx context.Context, ref string) (*model.Issue, error) {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return nil, apperr.NotFound("issue_not_found", "Issue not found")
	}
	q := r.db.WithContext(ctx).Where("deleted_at IS NULL")
	if ids.Valid(ref) {
		q = q.Where("id = ?", ref)
	} else {
		key := NormalizeIssueKey(ref)
		if !LooksLikeIssueKey(key) {
			return nil, apperr.NotFound("issue_not_found", "Issue not found")
		}
		q = q.Where("key = ?", key)
	}
	var i model.Issue
	err := q.Take(&i).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("issue_not_found", "Issue not found")
	}
	return &i, err
}

// GetIssuesByIDs batch-loads issues by id.
func (r *Repository) GetIssuesByIDs(ctx context.Context, ids []string) ([]model.Issue, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	var out []model.Issue
	err := r.db.WithContext(ctx).Where("id IN ? AND deleted_at IS NULL", ids).Find(&out).Error
	return out, err
}

// UpdateIssue applies a partial update inside the caller's transaction.
func (r *Repository) UpdateIssue(ctx context.Context, tx *gorm.DB, id string, fields map[string]any) error {
	return tx.WithContext(ctx).Model(&model.Issue{}).Where("id = ?", id).Updates(fields).Error
}

// SyncSprintMembership keeps sprint_issues in step with issues.sprint_id. It drops the
// issue from open sprints other than sprintID (all of them when sprintID is nil) and
// records membership in sprintID, marking it as added after start when that sprint is
// active. Completed sprints keep their historical membership.
func (r *Repository) SyncSprintMembership(ctx context.Context, tx *gorm.DB, issueID string, sprintID *string) error {
	if err := tx.WithContext(ctx).Exec(`
		DELETE FROM sprint_issues si
		 USING sprints s
		 WHERE si.sprint_id = s.id AND si.issue_id = ?
		   AND s.status <> 'completed'
		   AND si.sprint_id IS DISTINCT FROM ?::uuid`, issueID, sprintID).Error; err != nil {
		return err
	}
	if sprintID == nil {
		return nil
	}
	return tx.WithContext(ctx).Exec(`
		INSERT INTO sprint_issues
		    (id, sprint_id, issue_id, added_at, added_after_start, committed_points, created_at, updated_at)
		SELECT gen_random_uuid(), s.id, i.id, now(), s.status = 'active',
		       CASE WHEN s.status = 'active' THEN i.story_points END, now(), now()
		  FROM sprints s
		  JOIN issues i ON i.id = ?
		 WHERE s.id = ? AND s.status <> 'completed'
		ON CONFLICT (sprint_id, issue_id) DO NOTHING`, issueID, *sprintID).Error
}

// SoftDeleteIssue archives an issue.
func (r *Repository) SoftDeleteIssue(ctx context.Context, tx *gorm.DB, id string, at time.Time) error {
	return tx.WithContext(ctx).Model(&model.Issue{}).Where("id = ?", id).
		Updates(map[string]any{"deleted_at": at, "updated_at": at}).Error
}

// ListIssues returns filtered, cursor-paginated issue summaries (no description).
func (r *Repository) ListIssues(ctx context.Context, projectID string, f Filters, actorID string) ([]model.Issue, *string, error) {
	q := r.db.WithContext(ctx).Model(&model.Issue{}).
		Where("project_id = ?", projectID).Where("deleted_at IS NULL")
	q = r.applyFilters(q, projectID, f, actorID)

	dir := f.Sort.Dir
	q = q.Select(issueColumns).Order(f.Sort.Column + " " + dir).Order("id " + dir)

	if f.Cursor != "" {
		if !f.Sort.CursorSafe {
			return nil, nil, apperr.Invalid("invalid_cursor", "Pagination is not supported for this sort")
		}
		val, cid, err := DecodeCursor(f.Cursor, f.Sort)
		if err != nil {
			return nil, nil, err
		}
		typed, err := typedCursorValue(f.Sort.Column, val)
		if err != nil {
			return nil, nil, err
		}
		op := "<"
		if dir == "asc" {
			op = ">"
		}
		q = q.Where("("+f.Sort.Column+" "+op+" ?) OR ("+f.Sort.Column+" = ? AND id "+op+" ?)",
			typed, typed, cid)
	}

	limit := f.Limit
	if limit <= 0 {
		limit = 50
	}
	q = q.Limit(limit + 1)

	var issues []model.Issue
	if err := q.Find(&issues).Error; err != nil {
		return nil, nil, err
	}
	var next *string
	if len(issues) > limit {
		issues = issues[:limit]
		last := issues[len(issues)-1]
		c := EncodeCursor(f.Sort, SortValue(&last, f.Sort), last.ID)
		next = &c
	}
	return issues, next, nil
}

// ListIssuesByProject loads every live issue for the board, in column order.
func (r *Repository) ListIssuesByProject(ctx context.Context, projectID string) ([]model.Issue, error) {
	var out []model.Issue
	err := r.db.WithContext(ctx).Model(&model.Issue{}).
		Select(issueColumns).
		Where("project_id = ? AND deleted_at IS NULL", projectID).
		Order("position ASC, created_at ASC").Find(&out).Error
	return out, err
}

// MaxPosition returns the highest position in a project status column.
func (r *Repository) MaxPosition(ctx context.Context, projectID, statusID string) (float64, error) {
	var row struct {
		Max *float64 `gorm:"column:max"`
	}
	err := r.db.WithContext(ctx).Model(&model.Issue{}).
		Where("project_id = ? AND status_id = ? AND deleted_at IS NULL", projectID, statusID).
		Select("MAX(position) AS max").Scan(&row).Error
	if err != nil || row.Max == nil {
		return 0, err
	}
	return *row.Max, nil
}

// RenormalizeColumn evenly re-spaces every issue in a status column.
func (r *Repository) RenormalizeColumn(ctx context.Context, tx *gorm.DB, projectID, statusID string) error {
	var ids []string
	if err := tx.WithContext(ctx).Model(&model.Issue{}).
		Where("project_id = ? AND status_id = ? AND deleted_at IS NULL", projectID, statusID).
		Order("position ASC, id ASC").Pluck("id", &ids).Error; err != nil {
		return err
	}
	for i, id := range ids {
		if err := tx.WithContext(ctx).Model(&model.Issue{}).Where("id = ?", id).
			Update("position", positionGap*float64(i+1)).Error; err != nil {
			return err
		}
	}
	return nil
}

func (r *Repository) applyFilters(q *gorm.DB, projectID string, f Filters, actorID string) *gorm.DB {
	if f.StatusID != "" {
		q = q.Where("status_id = ?", f.StatusID)
	}
	if f.StatusCategory != "" {
		q = q.Where("status_id IN (?)", r.db.Model(&model.ProjectStatus{}).Select("id").
			Where("project_id = ? AND category = ?", projectID, f.StatusCategory))
	}
	if len(f.Priority) > 0 {
		q = q.Where("priority IN ?", f.Priority)
	}
	if len(f.Type) > 0 {
		q = q.Where("type IN ?", f.Type)
	}
	q = applyUserFilter(q, "assignee_id", f.Assignee, actorID)
	q = applyUserFilter(q, "reporter_id", f.Reporter, actorID)

	switch strings.ToLower(f.Sprint) {
	case "none", "backlog":
		q = q.Where("sprint_id IS NULL")
	case "":
	default:
		q = q.Where("sprint_id = ?", f.Sprint)
	}

	if f.Epic != "" {
		if strings.EqualFold(f.Epic, "none") {
			q = q.Where("epic_id IS NULL")
		} else {
			q = q.Where("epic_id = ?", f.Epic)
		}
	}

	if f.Label != "" {
		q = q.Where("id IN (?)", r.db.Table("issue_labels").Select("issue_id").
			Where("label_id = ?", f.Label))
	}

	switch f.Due {
	case "overdue":
		q = q.Where("due_date < ? AND completed_at IS NULL", startOfDay(time.Now()))
	case "this_week":
		today := startOfDay(time.Now())
		q = q.Where("due_date >= ? AND due_date < ?", today, today.AddDate(0, 0, 7))
	}
	if f.DueFrom != nil {
		q = q.Where("due_date >= ?", *f.DueFrom)
	}
	if f.DueTo != nil {
		q = q.Where("due_date <= ?", *f.DueTo)
	}
	if f.CreatedFrom != nil {
		q = q.Where("created_at >= ?", *f.CreatedFrom)
	}
	if f.CreatedTo != nil {
		q = q.Where("created_at <= ?", *f.CreatedTo)
	}
	if f.UpdatedFrom != nil {
		q = q.Where("updated_at >= ?", *f.UpdatedFrom)
	}
	if f.UpdatedTo != nil {
		q = q.Where("updated_at <= ?", *f.UpdatedTo)
	}
	if f.Q != "" {
		like := "%" + f.Q + "%"
		q = q.Where("(title ILIKE ? OR description_text ILIKE ? OR key ILIKE ?)", like, like, like)
	}
	return q
}

func applyUserFilter(q *gorm.DB, column, value, actorID string) *gorm.DB {
	switch strings.ToLower(value) {
	case "":
		return q
	case "me":
		if actorID == "" {
			return q.Where(column + " IS NULL")
		}
		return q.Where(column+" = ?", actorID)
	case "none", "unassigned":
		return q.Where(column + " IS NULL")
	default:
		return q.Where(column+" = ?", value)
	}
}

func typedCursorValue(column, value string) (any, error) {
	switch column {
	case "updated_at", "created_at", "due_date":
		t, err := time.Parse(time.RFC3339Nano, value)
		if err != nil {
			return nil, apperr.Invalid("invalid_cursor", "Invalid pagination cursor")
		}
		return t, nil
	case "number":
		n, err := strconv.ParseInt(value, 10, 64)
		if err != nil {
			return nil, apperr.Invalid("invalid_cursor", "Invalid pagination cursor")
		}
		return n, nil
	case "position":
		f, err := strconv.ParseFloat(value, 64)
		if err != nil {
			return nil, apperr.Invalid("invalid_cursor", "Invalid pagination cursor")
		}
		return f, nil
	default:
		return value, nil
	}
}

// ---------------------------------------------------------------- labels -----

// AddIssueLabel attaches a label, ignoring duplicates.
func (r *Repository) AddIssueLabel(ctx context.Context, tx *gorm.DB, issueID, labelID string) error {
	return tx.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).
		Create(&model.IssueLabel{IssueID: issueID, LabelID: labelID}).Error
}

// RemoveAllIssueLabels clears an issue's labels.
func (r *Repository) RemoveAllIssueLabels(ctx context.Context, tx *gorm.DB, issueID string) error {
	return tx.WithContext(ctx).Where("issue_id = ?", issueID).Delete(&model.IssueLabel{}).Error
}

// LabelIDsForIssue returns an issue's label ids.
func (r *Repository) LabelIDsForIssue(ctx context.Context, issueID string) ([]string, error) {
	var ids []string
	err := r.db.WithContext(ctx).Model(&model.IssueLabel{}).
		Where("issue_id = ?", issueID).Pluck("label_id", &ids).Error
	return ids, err
}

// GetLabel loads a project label.
func (r *Repository) GetLabel(ctx context.Context, id string) (*model.ProjectLabel, error) {
	var l model.ProjectLabel
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&l).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("label_not_found", "Label not found")
	}
	return &l, err
}

type issueLabelRow struct {
	IssueID     string    `gorm:"column:issue_id"`
	ID          string    `gorm:"column:id"`
	ProjectID   string    `gorm:"column:project_id"`
	Name        string    `gorm:"column:name"`
	Color       string    `gorm:"column:color"`
	Description *string   `gorm:"column:description"`
	CreatedAt   time.Time `gorm:"column:created_at"`
}

func (r *Repository) labelsForIssues(ctx context.Context, issueIDs []string) (map[string][]model.ProjectLabel, error) {
	out := map[string][]model.ProjectLabel{}
	if len(issueIDs) == 0 {
		return out, nil
	}
	var rows []issueLabelRow
	err := r.db.WithContext(ctx).Table("issue_labels il").
		Select("il.issue_id, l.id, l.project_id, l.name, l.color, l.description, l.created_at").
		Joins("JOIN project_labels l ON l.id = il.label_id").
		Where("il.issue_id IN ?", issueIDs).
		Order("l.name ASC").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.IssueID] = append(out[row.IssueID], model.ProjectLabel{
			Base:        model.Base{ID: row.ID, CreatedAt: row.CreatedAt},
			ProjectID:   row.ProjectID,
			Name:        row.Name,
			Color:       row.Color,
			Description: row.Description,
		})
	}
	return out, nil
}

// ---------------------------------------------------------------- comments ---

// CreateComment inserts a comment.
func (r *Repository) CreateComment(ctx context.Context, tx *gorm.DB, c *model.IssueComment) error {
	return tx.WithContext(ctx).Create(c).Error
}

// ListComments returns live comments for an issue, oldest first.
func (r *Repository) ListComments(ctx context.Context, issueID string, limit int) ([]model.IssueComment, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	var out []model.IssueComment
	err := r.db.WithContext(ctx).Where("issue_id = ? AND deleted_at IS NULL", issueID).
		Order("created_at ASC").Limit(limit).Find(&out).Error
	return out, err
}

// GetComment loads a live comment.
func (r *Repository) GetComment(ctx context.Context, id string) (*model.IssueComment, error) {
	var c model.IssueComment
	err := r.db.WithContext(ctx).Where("id = ? AND deleted_at IS NULL", id).Take(&c).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("comment_not_found", "Comment not found")
	}
	return &c, err
}

// UpdateComment edits a comment body.
func (r *Repository) UpdateComment(ctx context.Context, tx *gorm.DB, id, body string, at time.Time) error {
	return tx.WithContext(ctx).Model(&model.IssueComment{}).Where("id = ?", id).
		Updates(map[string]any{"body": body, "edited_at": at, "updated_at": at}).Error
}

// SoftDeleteComment tombstones a comment.
func (r *Repository) SoftDeleteComment(ctx context.Context, tx *gorm.DB, id string, at time.Time) error {
	return tx.WithContext(ctx).Model(&model.IssueComment{}).Where("id = ?", id).
		Updates(map[string]any{"deleted_at": at, "updated_at": at}).Error
}

// ---------------------------------------------------------------- links ------

// CreateLink inserts a typed issue link, ignoring duplicates.
func (r *Repository) CreateLink(ctx context.Context, tx *gorm.DB, l *model.IssueLink) error {
	return tx.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).Create(l).Error
}

// GetLink loads an issue link.
func (r *Repository) GetLink(ctx context.Context, id string) (*model.IssueLink, error) {
	var l model.IssueLink
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&l).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("link_not_found", "Link not found")
	}
	return &l, err
}

// DeleteLink removes a link by id.
func (r *Repository) DeleteLink(ctx context.Context, tx *gorm.DB, id string) error {
	return tx.WithContext(ctx).Where("id = ?", id).Delete(&model.IssueLink{}).Error
}

// DeleteLinkByPair removes one directed link if present.
func (r *Repository) DeleteLinkByPair(ctx context.Context, tx *gorm.DB, issueID, linkedID, relation string) error {
	return tx.WithContext(ctx).
		Where("issue_id = ? AND linked_issue_id = ? AND relation = ?", issueID, linkedID, relation).
		Delete(&model.IssueLink{}).Error
}

// LinksForIssue lists outbound links for an issue.
func (r *Repository) LinksForIssue(ctx context.Context, issueID string) ([]model.IssueLink, error) {
	out := []model.IssueLink{}
	err := r.db.WithContext(ctx).Where("issue_id = ?", issueID).Order("created_at ASC").Find(&out).Error
	return out, err
}

// SetParent sets or clears an issue's parent.
func (r *Repository) SetParent(ctx context.Context, tx *gorm.DB, issueID string, parentID *string) error {
	return tx.WithContext(ctx).Model(&model.Issue{}).Where("id = ?", issueID).
		Update("parent_id", parentID).Error
}

// ---------------------------------------------------------------- watchers ---

// AddWatcher subscribes a user, ignoring duplicates.
func (r *Repository) AddWatcher(ctx context.Context, tx *gorm.DB, issueID, userID string) error {
	return tx.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).
		Create(&model.IssueWatcher{IssueID: issueID, UserID: userID}).Error
}

// WatcherIDs lists users watching an issue.
func (r *Repository) WatcherIDs(ctx context.Context, issueID string) ([]string, error) {
	var out []string
	err := r.db.WithContext(ctx).Model(&model.IssueWatcher{}).
		Where("issue_id = ?", issueID).Pluck("user_id", &out).Error
	return out, err
}

// ---------------------------------------------------------------- users ------

// UsersByIDs batch-loads user profiles for API responses.
func (r *Repository) UsersByIDs(ctx context.Context, userIDs []string) (map[string]model.UserDTO, error) {
	out := map[string]model.UserDTO{}
	if len(userIDs) == 0 {
		return out, nil
	}
	var rows []model.UserDTO
	err := r.db.WithContext(ctx).Table("users").
		Select("id, email, name, avatar_url, timezone, created_at").
		Where("id IN ?", userIDs).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, u := range rows {
		out[u.ID] = u
	}
	return out, nil
}

// ActiveWorkspaceMemberIDs filters userIDs to those that are active members of
// the given workspace, preserving the input order. Unknown ids and
// non-members are dropped.
func (r *Repository) ActiveWorkspaceMemberIDs(ctx context.Context, workspaceID string, userIDs []string) ([]string, error) {
	if workspaceID == "" || len(userIDs) == 0 {
		return nil, nil
	}
	var rows []string
	err := r.db.WithContext(ctx).Table("workspace_members").
		Where("workspace_id = ? AND status = ? AND user_id IN ?", workspaceID, "active", userIDs).
		Pluck("user_id", &rows).Error
	if err != nil {
		return nil, err
	}
	active := make(map[string]bool, len(rows))
	for _, id := range rows {
		active[id] = true
	}
	out := make([]string, 0, len(userIDs))
	for _, id := range userIDs {
		if active[id] {
			out = append(out, id)
		}
	}
	return out, nil
}

// ---------------------------------------------------------------- attachments

type attachmentRow struct {
	ID         string    `gorm:"column:id"`
	FileID     string    `gorm:"column:file_id"`
	Filename   string    `gorm:"column:filename"`
	MimeType   string    `gorm:"column:mime_type"`
	SizeBytes  int64     `gorm:"column:size_bytes"`
	UploaderID *string   `gorm:"column:uploader_id"`
	CreatedAt  time.Time `gorm:"column:created_at"`
}

// GetFile loads an uploaded file's metadata.
func (r *Repository) GetFile(ctx context.Context, id string) (*model.File, error) {
	var f model.File
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&f).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("file_not_found", "File not found")
	}
	return &f, err
}

// CreateAttachment links a file to an issue, ignoring duplicates.
func (r *Repository) CreateAttachment(ctx context.Context, tx *gorm.DB, a *model.IssueAttachment) error {
	return tx.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).Create(a).Error
}

// AttachmentsForIssue lists an issue's attachments with file metadata.
func (r *Repository) AttachmentsForIssue(ctx context.Context, issueID string) ([]attachmentRow, error) {
	var rows []attachmentRow
	err := r.db.WithContext(ctx).Table("issue_attachments a").
		Select("a.id, a.file_id, f.original_filename AS filename, f.mime_type, f.size_bytes, f.uploader_id, a.created_at").
		Joins("JOIN files f ON f.id = a.file_id").
		Where("a.issue_id = ?", issueID).
		Order("a.created_at ASC").Scan(&rows).Error
	return rows, err
}

// ---------------------------------------------------------------- code links -

type codeLinkRow struct {
	ID           string     `gorm:"column:id"`
	Provider     string     `gorm:"column:provider"`
	Kind         string     `gorm:"column:kind"`
	State        string     `gorm:"column:state"`
	IsDraft      bool       `gorm:"column:is_draft"`
	Number       int        `gorm:"column:number"`
	Title        string     `gorm:"column:title"`
	URL          *string    `gorm:"column:url"`
	AuthorName   *string    `gorm:"column:author_name"`
	AuthorAvatar *string    `gorm:"column:author_avatar"`
	SourceBranch *string    `gorm:"column:source_branch"`
	BaseBranch   *string    `gorm:"column:base_branch"`
	Repository   *string    `gorm:"column:repository"`
	OpenedAt     *time.Time `gorm:"column:opened_at"`
	UpdatedAt    *time.Time `gorm:"column:updated_at"`
	MergedAt     *time.Time `gorm:"column:merged_at"`
	ClosedAt     *time.Time `gorm:"column:closed_at"`
}

// CodeLinksForIssue lists provider-neutral code links for an issue.
func (r *Repository) CodeLinksForIssue(ctx context.Context, issueID string) ([]codeLinkRow, error) {
	var rows []codeLinkRow
	err := r.db.WithContext(ctx).Table("issue_code_links cl").
		Select("cl.id, ci.provider, ci.kind, ci.state, ci.is_draft, ci.number, ci.title, ci.url, "+
			"ci.author_name, ci.author_avatar, ci.source_branch, ci.base_branch, "+
			"er.full_name AS repository, ci.opened_at, ci.updated_at, ci.merged_at, ci.closed_at").
		Joins("JOIN external_code_items ci ON ci.id = cl.external_code_item_id").
		Joins("LEFT JOIN external_repositories er ON er.id = ci.repository_id").
		Where("cl.issue_id = ?", issueID).
		Order("ci.updated_at DESC NULLS LAST").Scan(&rows).Error
	return rows, err
}

// ---------------------------------------------------------------- assembly ---

type subtaskCount struct {
	total int
	done  int
}

type subtaskCountRow struct {
	ParentID string `gorm:"column:parent_id"`
	Total    int    `gorm:"column:total"`
	Done     int    `gorm:"column:done"`
}

func (r *Repository) subtaskCounts(ctx context.Context, issueIDs []string) (map[string]subtaskCount, error) {
	out := map[string]subtaskCount{}
	if len(issueIDs) == 0 {
		return out, nil
	}
	var rows []subtaskCountRow
	err := r.db.WithContext(ctx).Table("issues i").
		Select("i.parent_id, COUNT(*) AS total, COUNT(*) FILTER (WHERE s.is_terminal) AS done").
		Joins("JOIN project_statuses s ON s.id = i.status_id").
		Where("i.parent_id IN ? AND i.deleted_at IS NULL", issueIDs).
		Group("i.parent_id").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.ParentID] = subtaskCount{total: row.Total, done: row.Done}
	}
	return out, nil
}

type countRow struct {
	IssueID string `gorm:"column:issue_id"`
	Count   int    `gorm:"column:count"`
}

func (r *Repository) codeLinkCounts(ctx context.Context, issueIDs []string) (map[string]int, error) {
	out := map[string]int{}
	if len(issueIDs) == 0 {
		return out, nil
	}
	var rows []countRow
	err := r.db.WithContext(ctx).Table("issue_code_links").
		Select("issue_id, COUNT(*) AS count").
		Where("issue_id IN ?", issueIDs).Group("issue_id").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.IssueID] = row.Count
	}
	return out, nil
}

// AssembleSummaries batches status, user, label, subtask and code-link lookups
// for a set of issues, avoiding N+1 queries. Descriptions are not included.
func (r *Repository) AssembleSummaries(ctx context.Context, issues []model.Issue) ([]IssueSummary, error) {
	out := make([]IssueSummary, 0, len(issues))
	if len(issues) == 0 {
		return out, nil
	}
	issueIDs := make([]string, 0, len(issues))
	statusSet := map[string]bool{}
	userSet := map[string]bool{}
	for i := range issues {
		issueIDs = append(issueIDs, issues[i].ID)
		if issues[i].StatusID != "" {
			statusSet[issues[i].StatusID] = true
		}
		if issues[i].AssigneeID != nil {
			userSet[*issues[i].AssigneeID] = true
		}
		if issues[i].ReporterID != nil {
			userSet[*issues[i].ReporterID] = true
		}
	}

	statuses, err := r.StatusesByIDs(ctx, mapKeys(statusSet))
	if err != nil {
		return nil, err
	}
	users, err := r.UsersByIDs(ctx, mapKeys(userSet))
	if err != nil {
		return nil, err
	}
	labels, err := r.labelsForIssues(ctx, issueIDs)
	if err != nil {
		return nil, err
	}
	subtasks, err := r.subtaskCounts(ctx, issueIDs)
	if err != nil {
		return nil, err
	}
	codeLinks, err := r.codeLinkCounts(ctx, issueIDs)
	if err != nil {
		return nil, err
	}

	for i := range issues {
		is := issues[i]
		sum := IssueSummary{
			ID: is.ID, Key: is.Key, Number: is.Number, ProjectID: is.ProjectID,
			Title: is.Title, Type: is.Type, Status: statuses[is.StatusID],
			Priority: is.Priority, SprintID: is.SprintID, EpicID: is.EpicID,
			ParentID: is.ParentID, StoryPoints: is.StoryPoints, DueDate: is.DueDate,
			CompletedAt: is.CompletedAt, CreatedAt: is.CreatedAt, UpdatedAt: is.UpdatedAt,
		}
		if is.AssigneeID != nil {
			if u, ok := users[*is.AssigneeID]; ok {
				uu := u
				sum.Assignee = &uu
			}
		}
		if is.ReporterID != nil {
			if u, ok := users[*is.ReporterID]; ok {
				uu := u
				sum.Reporter = &uu
			}
		}
		sum.Labels = labels[is.ID]
		if sum.Labels == nil {
			sum.Labels = []model.ProjectLabel{}
		}
		if c, ok := subtasks[is.ID]; ok {
			sum.SubtaskTotal = c.total
			sum.SubtaskDone = c.done
		}
		sum.CodeLinksCount = codeLinks[is.ID]
		out = append(out, sum)
	}
	return out, nil
}

func mapKeys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}
