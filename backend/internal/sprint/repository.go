package sprint

import (
	"context"
	"errors"
	"time"

	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
)

// Repository is the GORM persistence layer for sprints, their issue membership and
// burndown snapshots.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the sprint repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// WithTx returns a repository bound to a transaction handle so multi-row mutations
// can run atomically inside Service-owned transactions.
func (r *Repository) WithTx(tx *gorm.DB) *Repository { return &Repository{db: tx} }

// SprintRow is the raw shape of a sprint plus its aggregate counters.
type SprintRow struct {
	ID                   string     `json:"id"`
	ProjectID            string     `json:"project_id"`
	Name                 string     `json:"name"`
	Goal                 *string    `json:"goal"`
	StartDate            *time.Time `json:"start_date"`
	EndDate              *time.Time `json:"end_date"`
	Status               string     `json:"status"`
	CreatedBy            *string    `json:"created_by"`
	StartedAt            *time.Time `json:"started_at"`
	CompletedAt          *time.Time `json:"completed_at"`
	CreatedAt            time.Time  `json:"created_at"`
	UpdatedAt            time.Time  `json:"updated_at"`
	IssueCount           int        `json:"issue_count"`
	CompletedCount       int        `json:"completed_count"`
	StoryPointsCommitted float64    `json:"story_points_committed"`
	StoryPointsCompleted float64    `json:"story_points_completed"`
}

const sprintRowSelect = `
	SELECT s.id, s.project_id, s.name, s.goal, s.start_date, s.end_date, s.status,
	       s.created_by, s.started_at, s.completed_at, s.created_at, s.updated_at,
	       COUNT(si.issue_id)                                                       AS issue_count,
	       COUNT(si.issue_id) FILTER (WHERE ps.category = 'done'
	                                  AND (s.completed_at IS NULL OR i.completed_at IS NULL
	                                       OR i.completed_at <= s.completed_at))    AS completed_count,
	       COALESCE(SUM(COALESCE(si.committed_points, i.story_points)), 0)          AS story_points_committed,
	       COALESCE(SUM(i.story_points) FILTER (WHERE ps.category = 'done'
	                                  AND (s.completed_at IS NULL OR i.completed_at IS NULL
	                                       OR i.completed_at <= s.completed_at)), 0) AS story_points_completed
	  FROM sprints s
	  LEFT JOIN sprint_issues si ON si.sprint_id = s.id
	  LEFT JOIN issues i ON i.id = si.issue_id AND i.deleted_at IS NULL
	  LEFT JOIN project_statuses ps ON ps.id = i.status_id`

// Create inserts a sprint.
func (r *Repository) Create(ctx context.Context, s *model.Sprint) error {
	return r.db.WithContext(ctx).Create(s).Error
}

// Get loads a sprint by id.
func (r *Repository) Get(ctx context.Context, id string) (*model.Sprint, error) {
	var s model.Sprint
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("sprint_not_found", "Sprint not found")
	}
	return &s, err
}

// ListByProject returns every sprint for a project with aggregate counters.
func (r *Repository) ListByProject(ctx context.Context, projectID string) ([]SprintRow, error) {
	var rows []SprintRow
	err := r.db.WithContext(ctx).Raw(
		sprintRowSelect+` WHERE s.project_id = ? GROUP BY s.id ORDER BY s.start_date NULLS LAST, s.created_at`,
		projectID).Scan(&rows).Error
	return rows, err
}

// GetRow loads a single sprint row with aggregate counters.
func (r *Repository) GetRow(ctx context.Context, id string) (*SprintRow, error) {
	var rows []SprintRow
	err := r.db.WithContext(ctx).Raw(
		sprintRowSelect+` WHERE s.id = ? GROUP BY s.id`, id).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, apperr.NotFound("sprint_not_found", "Sprint not found")
	}
	return &rows[0], nil
}

// Update applies a partial update to a sprint.
func (r *Repository) Update(ctx context.Context, id string, fields map[string]any) error {
	fields["updated_at"] = time.Now().UTC()
	res := r.db.WithContext(ctx).Model(&model.Sprint{}).Where("id = ?", id).Updates(fields)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apperr.NotFound("sprint_not_found", "Sprint not found")
	}
	return nil
}

// ActiveForProject returns the project's active sprint, or (nil, nil) when none.
func (r *Repository) ActiveForProject(ctx context.Context, projectID string) (*model.Sprint, error) {
	var s model.Sprint
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND status = 'active'", projectID).Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

// NextPlanned returns the earliest planned sprint in a project, or (nil, nil).
func (r *Repository) NextPlanned(ctx context.Context, projectID string) (*model.Sprint, error) {
	var s model.Sprint
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND status = 'planned'", projectID).
		Order("start_date NULLS LAST, created_at").Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

// WorkspaceForProject resolves the workspace owning a project.
func (r *Repository) WorkspaceForProject(ctx context.Context, projectID string) (string, error) {
	var wsID string
	err := r.db.WithContext(ctx).Raw(
		`SELECT workspace_id FROM projects WHERE id = ? AND deleted_at IS NULL`, projectID).Scan(&wsID).Error
	if err != nil {
		return "", err
	}
	if wsID == "" {
		return "", apperr.NotFound("project_not_found", "Project not found")
	}
	return wsID, nil
}

// SnapshotCommitted copies the current story points of every issue in the sprint into
// sprint_issues.committed_points. This is the immutable commitment used by reports.
func (r *Repository) SnapshotCommitted(ctx context.Context, sprintID string) error {
	return r.db.WithContext(ctx).Exec(`
		UPDATE sprint_issues si
		   SET committed_points = i.story_points, updated_at = now()
		  FROM issues i
		 WHERE si.issue_id = i.id AND si.sprint_id = ?`, sprintID).Error
}

// IssuesInProject returns the issues among ids that belong to projectID.
func (r *Repository) IssuesInProject(ctx context.Context, projectID string, issueIDs []string) ([]model.Issue, error) {
	if len(issueIDs) == 0 {
		return nil, nil
	}
	var issues []model.Issue
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND deleted_at IS NULL AND id IN ?", projectID, issueIDs).
		Find(&issues).Error
	return issues, err
}

// UpsertSprintIssue adds (or refreshes) an issue in a sprint and points the issue at
// the sprint. Memberships in other open sprints are dropped so an issue never counts
// in two sprints; completed sprints keep their historical membership. addedAfterStart
// marks scope added after the sprint started.
func (r *Repository) UpsertSprintIssue(ctx context.Context, sprintID, issueID string, addedAfterStart bool, committed *float64) error {
	if err := r.db.WithContext(ctx).Exec(`
		DELETE FROM sprint_issues si
		 USING sprints s
		 WHERE si.sprint_id = s.id AND si.issue_id = ?
		   AND s.status <> 'completed'
		   AND si.sprint_id <> ?`, issueID, sprintID).Error; err != nil {
		return err
	}
	err := r.db.WithContext(ctx).Exec(`
		INSERT INTO sprint_issues
		    (id, sprint_id, issue_id, added_at, added_after_start, committed_points, created_at, updated_at)
		VALUES (?, ?, ?, now(), ?, ?, now(), now())
		ON CONFLICT (sprint_id, issue_id) DO UPDATE
		    SET added_after_start = EXCLUDED.added_after_start,
		        committed_points   = EXCLUDED.committed_points,
		        updated_at         = now()`,
		ids.New(), sprintID, issueID, addedAfterStart, committed).Error
	if err != nil {
		return err
	}
	return r.db.WithContext(ctx).Exec(`
		UPDATE issues SET sprint_id = ?, in_backlog = false, updated_at = now() WHERE id = ?`,
		sprintID, issueID).Error
}

// RemoveSprintIssue removes an issue from a sprint and returns it to the backlog.
func (r *Repository) RemoveSprintIssue(ctx context.Context, sprintID, issueID string) error {
	if err := r.db.WithContext(ctx).
		Where("sprint_id = ? AND issue_id = ?", sprintID, issueID).
		Delete(&model.SprintIssue{}).Error; err != nil {
		return err
	}
	return r.db.WithContext(ctx).Exec(`
		UPDATE issues SET sprint_id = NULL, in_backlog = true, updated_at = now()
		 WHERE id = ? AND sprint_id = ?`, issueID, sprintID).Error
}

// MoveUnfinishedToBacklog moves every non-terminal issue out of a sprint into the
// backlog and returns the number of affected issues.
func (r *Repository) MoveUnfinishedToBacklog(ctx context.Context, sprintID, projectID string) (int64, error) {
	res := r.db.WithContext(ctx).Exec(`
		UPDATE issues SET sprint_id = NULL, in_backlog = true, updated_at = now()
		 WHERE sprint_id = ?
		   AND status_id IN (SELECT id FROM project_statuses
		                      WHERE project_id = ? AND category NOT IN ('done','canceled'))`,
		sprintID, projectID)
	return res.RowsAffected, res.Error
}

// MoveUnfinishedToSprint moves every non-terminal issue from the source sprint to the
// destination sprint, recording the new membership as scope added after start when the
// destination is already active. It returns the number of moved issues.
func (r *Repository) MoveUnfinishedToSprint(ctx context.Context, sprintID, projectID, destID string, destActive bool) (int64, error) {
	if err := r.db.WithContext(ctx).Exec(`
		INSERT INTO sprint_issues
		    (id, sprint_id, issue_id, added_at, added_after_start, committed_points, created_at, updated_at)
		SELECT gen_random_uuid(), ?, i.id, now(), ?,
		       CASE WHEN ? THEN i.story_points ELSE NULL END, now(), now()
		  FROM issues i
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE i.sprint_id = ? AND i.deleted_at IS NULL
		   AND ps.category NOT IN ('done','canceled')
		ON CONFLICT (sprint_id, issue_id) DO NOTHING`,
		destID, destActive, destActive, sprintID).Error; err != nil {
		return 0, err
	}
	res := r.db.WithContext(ctx).Exec(`
		UPDATE issues SET sprint_id = ?, in_backlog = false, updated_at = now()
		 WHERE sprint_id = ?
		   AND status_id IN (SELECT id FROM project_statuses
		                      WHERE project_id = ? AND category NOT IN ('done','canceled'))`,
		destID, sprintID, projectID)
	return res.RowsAffected, res.Error
}

// Snapshots returns the daily metric snapshots for a sprint, oldest first.
func (r *Repository) Snapshots(ctx context.Context, sprintID string) ([]model.SprintMetricSnapshot, error) {
	var rows []model.SprintMetricSnapshot
	err := r.db.WithContext(ctx).
		Where("sprint_id = ?", sprintID).
		Order("snapshot_date").Find(&rows).Error
	return rows, err
}

// CommittedPoints sums the committed story points recorded for a sprint.
func (r *Repository) CommittedPoints(ctx context.Context, sprintID string) (float64, error) {
	var v float64
	err := r.db.WithContext(ctx).Raw(`
		SELECT COALESCE(SUM(COALESCE(si.committed_points, i.story_points)), 0)
		  FROM sprint_issues si
		  LEFT JOIN issues i ON i.id = si.issue_id
		 WHERE si.sprint_id = ?`, sprintID).Scan(&v).Error
	return v, err
}

// CompletedPoints sums the story points of issues completed by the end of the sprint.
func (r *Repository) CompletedPoints(ctx context.Context, sprintID string) (float64, error) {
	var v float64
	err := r.db.WithContext(ctx).Raw(`
		SELECT COALESCE(SUM(i.story_points) FILTER (WHERE ps.category = 'done'), 0)
		  FROM sprint_issues si
		  JOIN sprints s ON s.id = si.sprint_id
		  JOIN issues i ON i.id = si.issue_id AND i.deleted_at IS NULL
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE si.sprint_id = ?
		   AND (s.completed_at IS NULL OR i.completed_at IS NULL OR i.completed_at <= s.completed_at)`, sprintID).Scan(&v).Error
	return v, err
}

// isUniqueViolation reports whether err is a unique-constraint violation.
func isUniqueViolation(err error) bool { return db.IsUniqueViolation(err) }
