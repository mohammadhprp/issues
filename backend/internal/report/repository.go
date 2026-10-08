package report

import (
	"context"
	"time"

	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"gorm.io/gorm"
)

// Repository runs the SQL aggregations that back reports. Every metric keys off
// project_statuses.category, never the human-readable status name.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the report repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// CountItem is a labelled count used by distribution widgets.
type CountItem struct {
	Key   string `json:"key"`
	Label string `json:"label"`
	Count int64  `json:"count"`
}

// SprintRef is the sprint header embedded in sprint reports.
type SprintRef struct {
	ID          string     `json:"id"`
	ProjectID   string     `json:"project_id"`
	Name        string     `json:"name"`
	Goal        *string    `json:"goal"`
	StartDate   *time.Time `json:"start_date"`
	EndDate     *time.Time `json:"end_date"`
	Status      string     `json:"status"`
	StartedAt   *time.Time `json:"started_at"`
	CompletedAt *time.Time `json:"completed_at"`
}

// OverviewCounts holds the headline project numbers.
type OverviewCounts struct {
	OpenIssues           int64   `json:"open_issues"`
	CompletedIssues      int64   `json:"completed_issues"`
	OverdueIssues        int64   `json:"overdue_issues"`
	StoryPointsCompleted float64 `json:"story_points_completed"`
}

// OverviewCounts aggregates headline project metrics. The completed metrics honour the
// optional date range; open/overdue reflect the current state.
func (r *Repository) OverviewCounts(ctx context.Context, projectID string, from, to *time.Time) (*OverviewCounts, error) {
	var out OverviewCounts
	err := r.db.WithContext(ctx).Raw(`
		SELECT
		  COUNT(*) FILTER (WHERE ps.category NOT IN ('done','canceled')) AS open_issues,
		  COUNT(*) FILTER (WHERE ps.category = 'done'
		                   AND (?::timestamptz IS NULL OR i.completed_at >= ?::timestamptz)
		                   AND (?::timestamptz IS NULL OR i.completed_at <= ?::timestamptz)) AS completed_issues,
		  COUNT(*) FILTER (WHERE i.due_date < current_date
		                   AND ps.category NOT IN ('done','canceled')) AS overdue_issues,
		  COALESCE(SUM(i.story_points) FILTER (WHERE ps.category = 'done'
		                   AND (?::timestamptz IS NULL OR i.completed_at >= ?::timestamptz)
		                   AND (?::timestamptz IS NULL OR i.completed_at <= ?::timestamptz)), 0) AS story_points_completed
		  FROM issues i
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE i.project_id = ? AND i.deleted_at IS NULL`,
		from, from, to, to, from, from, to, to, projectID).Scan(&out).Error
	return &out, err
}

// ActiveSprint returns the project's active sprint, or (nil, nil).
func (r *Repository) ActiveSprint(ctx context.Context, projectID string) (*SprintRef, error) {
	var rows []SprintRef
	err := r.db.WithContext(ctx).Raw(`
		SELECT id, project_id, name, goal, start_date, end_date, status, started_at, completed_at
		  FROM sprints WHERE project_id = ? AND status = 'active' LIMIT 1`, projectID).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, nil
	}
	return &rows[0], nil
}

// DistributionByStatus returns issue counts grouped by status category.
func (r *Repository) DistributionByStatus(ctx context.Context, projectID string) ([]CountItem, error) {
	var rows []CountItem
	err := r.db.WithContext(ctx).Raw(`
		SELECT ps.category AS key,
		       initcap(replace(ps.category, '_', ' ')) AS label,
		       COUNT(*) AS count
		  FROM issues i
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE i.project_id = ? AND i.deleted_at IS NULL
		 GROUP BY ps.category
		 ORDER BY count DESC`, projectID).Scan(&rows).Error
	return rows, err
}

// DistributionByPriority returns issue counts grouped by priority.
func (r *Repository) DistributionByPriority(ctx context.Context, projectID string) ([]CountItem, error) {
	var rows []CountItem
	err := r.db.WithContext(ctx).Raw(`
		SELECT i.priority AS key, initcap(i.priority) AS label, COUNT(*) AS count
		  FROM issues i
		 WHERE i.project_id = ? AND i.deleted_at IS NULL
		 GROUP BY i.priority
		 ORDER BY count DESC`, projectID).Scan(&rows).Error
	return rows, err
}

// DistributionByType returns issue counts grouped by type.
func (r *Repository) DistributionByType(ctx context.Context, projectID string) ([]CountItem, error) {
	var rows []CountItem
	err := r.db.WithContext(ctx).Raw(`
		SELECT i.type AS key, initcap(i.type) AS label, COUNT(*) AS count
		  FROM issues i
		 WHERE i.project_id = ? AND i.deleted_at IS NULL
		 GROUP BY i.type
		 ORDER BY count DESC`, projectID).Scan(&rows).Error
	return rows, err
}

// DistributionByAssignee returns issue counts grouped by assignee.
func (r *Repository) DistributionByAssignee(ctx context.Context, projectID string) ([]CountItem, error) {
	var rows []CountItem
	err := r.db.WithContext(ctx).Raw(`
		SELECT COALESCE(i.assignee_id::text, 'unassigned') AS key,
		       COALESCE(u.name, 'Unassigned') AS label,
		       COUNT(*) AS count
		  FROM issues i
		  LEFT JOIN users u ON u.id = i.assignee_id
		 WHERE i.project_id = ? AND i.deleted_at IS NULL
		 GROUP BY i.assignee_id, u.name
		 ORDER BY count DESC`, projectID).Scan(&rows).Error
	return rows, err
}

// EpicRow is the raw per-epic aggregate.
type EpicRow struct {
	ID              string  `json:"id"`
	Key             string  `json:"key"`
	Title           string  `json:"title"`
	Open            int64   `json:"open"`
	Closed          int64   `json:"closed"`
	Points          float64 `json:"points"`
	PointsCompleted float64 `json:"points_completed"`
}

// Epics aggregates child issue progress per epic.
func (r *Repository) Epics(ctx context.Context, projectID string) ([]EpicRow, error) {
	var rows []EpicRow
	err := r.db.WithContext(ctx).Raw(`
		SELECT e.id, e.key, e.title,
		       COUNT(c.id) FILTER (WHERE ps.category NOT IN ('done','canceled')) AS open,
		       COUNT(c.id) FILTER (WHERE ps.category = 'done') AS closed,
		       COALESCE(SUM(c.story_points), 0) AS points,
		       COALESCE(SUM(c.story_points) FILTER (WHERE ps.category = 'done'), 0) AS points_completed
		  FROM issues e
		  LEFT JOIN issues c ON c.epic_id = e.id AND c.deleted_at IS NULL
		  LEFT JOIN project_statuses ps ON ps.id = c.status_id
		 WHERE e.project_id = ? AND e.deleted_at IS NULL AND e.type = 'epic'
		 GROUP BY e.id
		 ORDER BY e.created_at`, projectID).Scan(&rows).Error
	return rows, err
}

// AvgCycleTime returns the average cycle time in hours for issues completed in the
// optional range. Cycle time is the first transition into in_progress until the first
// transition into done (docs/metrics.md).
func (r *Repository) AvgCycleTime(ctx context.Context, projectID string, from, to *time.Time) (*float64, error) {
	var row struct {
		AvgHours *float64
	}
	err := r.db.WithContext(ctx).Raw(`
		WITH prog AS (
		  SELECT a.issue_id, MIN(a.created_at) AS t
		    FROM activity_events a
		    JOIN project_statuses ps ON ps.id = a.new_value::uuid
		   WHERE a.project_id = ? AND a.event_type = 'issue.status_changed'
		     AND a.new_value ~ '^[0-9a-fA-F-]{36}$'
		     AND ps.category = 'in_progress'
		   GROUP BY a.issue_id
		),
		done AS (
		  SELECT a.issue_id, MIN(a.created_at) AS t
		    FROM activity_events a
		    JOIN project_statuses ps ON ps.id = a.new_value::uuid
		   WHERE a.project_id = ? AND a.event_type = 'issue.status_changed'
		     AND a.new_value ~ '^[0-9a-fA-F-]{36}$'
		     AND ps.category = 'done'
		   GROUP BY a.issue_id
		)
		SELECT AVG(EXTRACT(EPOCH FROM (d.t - p.t)) / 3600) AS avg_hours
		  FROM prog p
		  JOIN done d ON d.issue_id = p.issue_id
		 WHERE d.t >= p.t
		   AND (?::timestamptz IS NULL OR d.t >= ?::timestamptz)
		   AND (?::timestamptz IS NULL OR d.t <= ?::timestamptz)`,
		projectID, projectID, from, from, to, to).Scan(&row).Error
	return row.AvgHours, err
}

// SprintHeader loads a sprint scoped to a project.
func (r *Repository) SprintHeader(ctx context.Context, projectID, sprintID string) (*SprintRef, error) {
	var rows []SprintRef
	err := r.db.WithContext(ctx).Raw(`
		SELECT id, project_id, name, goal, start_date, end_date, status, started_at, completed_at
		  FROM sprints WHERE id = ? AND project_id = ?`, sprintID, projectID).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, apperr.NotFound("sprint_not_found", "Sprint not found")
	}
	return &rows[0], nil
}

// SprintCommittedPoints sums the commitment recorded when the sprint started.
func (r *Repository) SprintCommittedPoints(ctx context.Context, sprintID string) (float64, error) {
	var v float64
	err := r.db.WithContext(ctx).Raw(`
		SELECT COALESCE(SUM(COALESCE(si.committed_points, i.story_points)), 0)
		  FROM sprint_issues si
		  LEFT JOIN issues i ON i.id = si.issue_id
		 WHERE si.sprint_id = ?`, sprintID).Scan(&v).Error
	return v, err
}

// SprintCompletedPoints sums the story points of issues completed by the end of the
// sprint (docs/metrics.md). Active sprints count their current done issues.
func (r *Repository) SprintCompletedPoints(ctx context.Context, sprintID string) (float64, error) {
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

// SprintCarriedOver returns the points and count of issues that were in the sprint but
// not terminal when it completed (docs/metrics.md).
func (r *Repository) SprintCarriedOver(ctx context.Context, sprintID string) (float64, int64, error) {
	var row struct {
		Points float64
		Count  int64
	}
	err := r.db.WithContext(ctx).Raw(`
		SELECT COALESCE(SUM(i.story_points), 0) AS points, COUNT(*) AS count
		  FROM sprint_issues si
		  JOIN issues i ON i.id = si.issue_id
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE si.sprint_id = ?
		   AND ((i.completed_at IS NULL AND ps.category NOT IN ('done','canceled'))
		        OR i.completed_at > (SELECT completed_at FROM sprints WHERE id = ?))`,
		sprintID, sprintID).Scan(&row).Error
	return row.Points, row.Count, err
}

// SprintScopeAdded counts issues added after the sprint started.
func (r *Repository) SprintScopeAdded(ctx context.Context, sprintID string) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Raw(
		`SELECT COUNT(*) FROM sprint_issues WHERE sprint_id = ? AND added_after_start`, sprintID).Scan(&n).Error
	return n, err
}

// SprintScopeRemoved counts canceled issues that were in the sprint.
func (r *Repository) SprintScopeRemoved(ctx context.Context, sprintID string) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Raw(`
		SELECT COUNT(*)
		  FROM sprint_issues si
		  JOIN issues i ON i.id = si.issue_id
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE si.sprint_id = ? AND ps.category = 'canceled'`, sprintID).Scan(&n).Error
	return n, err
}

// SprintIssuesCompleted counts issues completed by the end of the sprint.
func (r *Repository) SprintIssuesCompleted(ctx context.Context, sprintID string) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Raw(`
		SELECT COUNT(*)
		  FROM sprint_issues si
		  JOIN sprints s ON s.id = si.sprint_id
		  JOIN issues i ON i.id = si.issue_id
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE si.sprint_id = ? AND ps.category = 'done'
		   AND (s.completed_at IS NULL OR i.completed_at IS NULL OR i.completed_at <= s.completed_at)`, sprintID).Scan(&n).Error
	return n, err
}

// SprintByStatus returns sprint issue counts by status category.
func (r *Repository) SprintByStatus(ctx context.Context, sprintID string) ([]CountItem, error) {
	var rows []CountItem
	err := r.db.WithContext(ctx).Raw(`
		SELECT ps.category AS key,
		       initcap(replace(ps.category, '_', ' ')) AS label,
		       COUNT(*) AS count
		  FROM sprint_issues si
		  JOIN issues i ON i.id = si.issue_id AND i.deleted_at IS NULL
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE si.sprint_id = ?
		 GROUP BY ps.category
		 ORDER BY count DESC`, sprintID).Scan(&rows).Error
	return rows, err
}

// SprintByAssignee returns sprint issue counts by assignee.
func (r *Repository) SprintByAssignee(ctx context.Context, sprintID string) ([]CountItem, error) {
	var rows []CountItem
	err := r.db.WithContext(ctx).Raw(`
		SELECT COALESCE(i.assignee_id::text, 'unassigned') AS key,
		       COALESCE(u.name, 'Unassigned') AS label,
		       COUNT(*) AS count
		  FROM sprint_issues si
		  JOIN issues i ON i.id = si.issue_id AND i.deleted_at IS NULL
		  LEFT JOIN users u ON u.id = i.assignee_id
		 WHERE si.sprint_id = ?
		 GROUP BY i.assignee_id, u.name
		 ORDER BY count DESC`, sprintID).Scan(&rows).Error
	return rows, err
}

// SprintSnapshots returns the persisted daily burndown snapshots for a sprint.
func (r *Repository) SprintSnapshots(ctx context.Context, sprintID string) ([]SnapshotRow, error) {
	var rows []SnapshotRow
	err := r.db.WithContext(ctx).Raw(`
		SELECT snapshot_date, total_points, completed_points, remaining_points
		  FROM sprint_metric_snapshots WHERE sprint_id = ? ORDER BY snapshot_date`, sprintID).Scan(&rows).Error
	return rows, err
}

// SnapshotRow is a raw sprint_metric_snapshots row.
type SnapshotRow struct {
	SnapshotDate    time.Time
	TotalPoints     float64
	CompletedPoints float64
	RemainingPoints float64
}

// TeamMemberRow is a project member identity.
type TeamMemberRow struct {
	UserID    string  `json:"user_id"`
	Name      string  `json:"name"`
	AvatarURL *string `json:"avatar_url"`
}

// TeamMembers lists project members.
func (r *Repository) TeamMembers(ctx context.Context, projectID string) ([]TeamMemberRow, error) {
	var rows []TeamMemberRow
	err := r.db.WithContext(ctx).Raw(`
		SELECT u.id AS user_id, u.name, u.avatar_url
		  FROM project_members pm
		  JOIN users u ON u.id = pm.user_id
		 WHERE pm.project_id = ?
		 ORDER BY u.name`, projectID).Scan(&rows).Error
	return rows, err
}

// AssigneeAggregate is a per-assignee work summary.
type AssigneeAggregate struct {
	UserID               string  `json:"user_id"`
	Assigned             int64   `json:"assigned"`
	Completed            int64   `json:"completed"`
	Open                 int64   `json:"open"`
	Overdue              int64   `json:"overdue"`
	StoryPointsCompleted float64 `json:"story_points_completed"`
}

// AssigneeAggregates aggregates issue workload per assignee.
func (r *Repository) AssigneeAggregates(ctx context.Context, projectID string, from, to *time.Time) (map[string]AssigneeAggregate, error) {
	var rows []AssigneeAggregate
	err := r.db.WithContext(ctx).Raw(`
		SELECT i.assignee_id::text AS user_id,
		       COUNT(*) AS assigned,
		       COUNT(*) FILTER (WHERE ps.category = 'done') AS completed,
		       COUNT(*) FILTER (WHERE ps.category NOT IN ('done','canceled')) AS open,
		       COUNT(*) FILTER (WHERE i.due_date < current_date
		                        AND ps.category NOT IN ('done','canceled')) AS overdue,
		       COALESCE(SUM(i.story_points) FILTER (WHERE ps.category = 'done'
		                        AND (?::timestamptz IS NULL OR i.completed_at >= ?::timestamptz)
		                        AND (?::timestamptz IS NULL OR i.completed_at <= ?::timestamptz)), 0) AS story_points_completed
		  FROM issues i
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE i.project_id = ? AND i.deleted_at IS NULL AND i.assignee_id IS NOT NULL
		 GROUP BY i.assignee_id`,
		from, from, to, to, projectID).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make(map[string]AssigneeAggregate, len(rows))
	for _, row := range rows {
		out[row.UserID] = row
	}
	return out, nil
}

// CycleTimeByAssignee averages cycle time per assignee for issues completed in range.
func (r *Repository) CycleTimeByAssignee(ctx context.Context, projectID string, from, to *time.Time) (map[string]float64, error) {
	var rows []struct {
		UserID   string
		AvgHours float64
	}
	err := r.db.WithContext(ctx).Raw(`
		WITH prog AS (
		  SELECT a.issue_id, MIN(a.created_at) AS t
		    FROM activity_events a
		    JOIN project_statuses ps ON ps.id = a.new_value::uuid
		   WHERE a.project_id = ? AND a.event_type = 'issue.status_changed'
		     AND a.new_value ~ '^[0-9a-fA-F-]{36}$'
		     AND ps.category = 'in_progress'
		   GROUP BY a.issue_id
		),
		done AS (
		  SELECT a.issue_id, MIN(a.created_at) AS t
		    FROM activity_events a
		    JOIN project_statuses ps ON ps.id = a.new_value::uuid
		   WHERE a.project_id = ? AND a.event_type = 'issue.status_changed'
		     AND a.new_value ~ '^[0-9a-fA-F-]{36}$'
		     AND ps.category = 'done'
		   GROUP BY a.issue_id
		)
		SELECT i.assignee_id::text AS user_id,
		       AVG(EXTRACT(EPOCH FROM (d.t - p.t)) / 3600) AS avg_hours
		  FROM prog p
		  JOIN done d ON d.issue_id = p.issue_id
		  JOIN issues i ON i.id = p.issue_id AND i.deleted_at IS NULL AND i.assignee_id IS NOT NULL
		 WHERE d.t >= p.t
		   AND (?::timestamptz IS NULL OR d.t >= ?::timestamptz)
		   AND (?::timestamptz IS NULL OR d.t <= ?::timestamptz)
		 GROUP BY i.assignee_id`,
		projectID, projectID, from, from, to, to).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make(map[string]float64, len(rows))
	for _, row := range rows {
		out[row.UserID] = row.AvgHours
	}
	return out, nil
}

// WorkspaceCounts aggregates headline workspace metrics.
func (r *Repository) WorkspaceCounts(ctx context.Context, workspaceID string) (*OverviewCounts, error) {
	var out OverviewCounts
	err := r.db.WithContext(ctx).Raw(`
		SELECT
		  COUNT(*) FILTER (WHERE ps.category NOT IN ('done','canceled')) AS open_issues,
		  COUNT(*) FILTER (WHERE ps.category = 'done') AS completed_issues,
		  COUNT(*) FILTER (WHERE i.due_date < current_date
		                   AND ps.category NOT IN ('done','canceled')) AS overdue_issues,
		  COALESCE(SUM(i.story_points) FILTER (WHERE ps.category = 'done'), 0) AS story_points_completed
		  FROM issues i
		  JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE i.workspace_id = ? AND i.deleted_at IS NULL`, workspaceID).Scan(&out).Error
	return &out, err
}

// WorkspaceActiveSprints counts active sprints across a workspace.
func (r *Repository) WorkspaceActiveSprints(ctx context.Context, workspaceID string) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Raw(`
		SELECT COUNT(*)
		  FROM sprints s
		  JOIN projects p ON p.id = s.project_id AND p.deleted_at IS NULL
		 WHERE p.workspace_id = ? AND s.status = 'active'`, workspaceID).Scan(&n).Error
	return n, err
}

// ProjectStat is a per-project workspace summary.
type ProjectStat struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Key       string `json:"key"`
	Open      int64  `json:"open"`
	Completed int64  `json:"completed"`
	Overdue   int64  `json:"overdue"`
}

// WorkspaceProjects aggregates issue counts per project in a workspace.
func (r *Repository) WorkspaceProjects(ctx context.Context, workspaceID string) ([]ProjectStat, error) {
	var rows []ProjectStat
	err := r.db.WithContext(ctx).Raw(`
		SELECT p.id, p.name, p.key,
		       COUNT(i.id) FILTER (WHERE ps.category NOT IN ('done','canceled')) AS open,
		       COUNT(i.id) FILTER (WHERE ps.category = 'done') AS completed,
		       COUNT(i.id) FILTER (WHERE i.due_date < current_date
		                        AND ps.category NOT IN ('done','canceled')) AS overdue
		  FROM projects p
		  LEFT JOIN issues i ON i.project_id = p.id AND i.deleted_at IS NULL
		  LEFT JOIN project_statuses ps ON ps.id = i.status_id
		 WHERE p.workspace_id = ? AND p.deleted_at IS NULL
		 GROUP BY p.id
		 ORDER BY p.name`, workspaceID).Scan(&rows).Error
	return rows, err
}
