package integrationdb_test

import (
	"testing"
	"time"

	"github.com/mohammadhprp/issues/internal/issue"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"github.com/mohammadhprp/issues/internal/report"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// sprintReport builds the sprint report against the shared test database.
func (f *fixture) sprintReport(sprintID string) *report.SprintReport {
	f.t.Helper()
	svc := report.NewService(report.NewRepository(f.db.G))
	rep, err := svc.SprintReport(f.ctx, f.projectID, sprintID)
	require.NoError(f.t, err)
	return rep
}

// A workspace without projects must return an empty projects list, not null.
func TestWorkspaceOverviewWithoutProjectsEncodesEmptyList(t *testing.T) {
	f := newFixture(t)

	svc := report.NewService(report.NewRepository(f.db.G))
	overview, err := svc.WorkspaceOverview(f.ctx, ids.New())
	require.NoError(t, err)
	require.NotNil(t, overview.Projects)
	assert.Empty(t, overview.Projects)
}

// Flow 7: creating an issue directly in an active sprint counts as scope added
// after start and is committed against the sprint.
func TestCreateIssueInActiveSprintCountsAsScopeAdded(t *testing.T) {
	f := newFixture(t)

	start := time.Now().UTC().AddDate(0, 0, -1)
	end := time.Now().UTC().AddDate(0, 0, 6)
	sprint, err := f.sprints.Create(f.ctx, f.userID, f.projectID, "Sprint 3", "", &start, &end)
	require.NoError(t, err)
	started, err := f.sprints.Start(f.ctx, f.userID, sprint.ID, start, end)
	require.NoError(t, err)
	require.Equal(t, "active", started.Status)

	points := 5.0
	created := f.createIssue("Created directly in the active sprint", issue.CreateInput{
		SprintID:    &sprint.ID,
		StoryPoints: &points,
	})
	require.NotNil(t, created.SprintID)
	assert.Equal(t, sprint.ID, *created.SprintID)

	rep := f.sprintReport(sprint.ID)
	assert.Equal(t, int64(1), rep.ScopeAdded, "issue created in the active sprint is scope added")
	assert.Equal(t, int64(0), rep.ScopeRemoved)
	assert.Equal(t, int64(1), rep.IssuesCarriedOver, "unfinished issue is carried over")
	assert.Equal(t, points, rep.CommittedPoints)
	assert.Equal(t, 0.0, rep.CompletedPoints)
}

// Flow 7 (guard): moving an issue between sprints through the planning endpoint
// must leave it in exactly one sprint.
func TestAddIssuesMovesIssueOutOfPreviousSprint(t *testing.T) {
	f := newFixture(t)

	start := time.Now().UTC().AddDate(0, 0, -1)
	end := time.Now().UTC().AddDate(0, 0, 6)
	sprintA, err := f.sprints.Create(f.ctx, f.userID, f.projectID, "Sprint A", "", &start, &end)
	require.NoError(t, err)
	sprintB, err := f.sprints.Create(f.ctx, f.userID, f.projectID, "Sprint B", "", &start, &end)
	require.NoError(t, err)

	points := 5.0
	created := f.createIssue("Moves between sprints", issue.CreateInput{
		SprintID:    &sprintA.ID,
		StoryPoints: &points,
	})

	_, err = f.sprints.AddIssues(f.ctx, f.userID, sprintB.ID, []string{created.ID})
	require.NoError(t, err)

	var memberships int64
	require.NoError(t, f.db.G.Raw(
		`SELECT COUNT(*) FROM sprint_issues WHERE issue_id = ?`, created.ID).Scan(&memberships).Error)
	assert.Equal(t, int64(1), memberships, "issue must belong to exactly one sprint")

	resolved, err := f.issues.Resolve(f.ctx, created.ID)
	require.NoError(t, err)
	require.NotNil(t, resolved.SprintID)
	assert.Equal(t, sprintB.ID, *resolved.SprintID)

	assert.Equal(t, int64(0), f.sprintReport(sprintA.ID).ScopeAdded, "old sprint no longer contains the issue")
	assert.Equal(t, int64(0), f.sprintReport(sprintB.ID).ScopeAdded, "planned sprint addition is not scope added")
}

// Flow 7 (guard): issues added to a planned sprint are not scope added when the
// sprint later starts, because they were committed at start.
func TestIssueAddedBeforeSprintStartIsNotScopeAdded(t *testing.T) {
	f := newFixture(t)

	start := time.Now().UTC().AddDate(0, 0, -1)
	end := time.Now().UTC().AddDate(0, 0, 6)
	sprint, err := f.sprints.Create(f.ctx, f.userID, f.projectID, "Sprint 4", "", &start, &end)
	require.NoError(t, err)

	createdPoints := 3.0
	created := f.createIssue("Created before start", issue.CreateInput{
		SprintID:    &sprint.ID,
		StoryPoints: &createdPoints,
	})
	require.NotNil(t, created.SprintID)

	addedPoints := 2.0
	added := f.createIssue("Dragged in before start", issue.CreateInput{StoryPoints: &addedPoints})
	_, err = f.sprints.AddIssues(f.ctx, f.userID, sprint.ID, []string{added.ID})
	require.NoError(t, err)

	_, err = f.sprints.Start(f.ctx, f.userID, sprint.ID, start, end)
	require.NoError(t, err)

	rep := f.sprintReport(sprint.ID)
	assert.Equal(t, int64(0), rep.ScopeAdded, "pre-start issues are committed, not scope added")
	assert.Equal(t, createdPoints+addedPoints, rep.CommittedPoints, "start snapshots the commitment")
	assert.Equal(t, int64(2), rep.IssuesCarriedOver)

	var afterStart int64
	require.NoError(t, f.db.G.Raw(
		`SELECT COUNT(*) FROM sprint_issues WHERE sprint_id = ? AND added_after_start`, sprint.ID).
		Scan(&afterStart).Error)
	assert.Zero(t, afterStart)
}

// Flow 7 (guard): completing a sprint freezes its completed points. An issue that
// is carried over and completed in a later sprint must not retroactively count as
// completed in the old sprint (nor be completed in two sprints at once).
func TestCompletedSprintFreezesCompletedPoints(t *testing.T) {
	f := newFixture(t)

	start := time.Now().UTC().AddDate(0, 0, -1)
	end := time.Now().UTC().AddDate(0, 0, 6)
	sprintA, err := f.sprints.Create(f.ctx, f.userID, f.projectID, "Sprint A", "", &start, &end)
	require.NoError(t, err)
	sprintB, err := f.sprints.Create(f.ctx, f.userID, f.projectID, "Sprint B", "", &start, &end)
	require.NoError(t, err)

	points := 5.0
	x := f.createIssue("Later done", issue.CreateInput{SprintID: &sprintA.ID, StoryPoints: &points})
	_, err = f.sprints.Start(f.ctx, f.userID, sprintA.ID, start, end)
	require.NoError(t, err)
	result, err := f.sprints.Complete(f.ctx, f.userID, sprintA.ID, "sprint:"+sprintB.ID)
	require.NoError(t, err)
	assert.Equal(t, int64(1), result.MovedIssues)

	_, err = f.sprints.Start(f.ctx, f.userID, sprintB.ID, start, end)
	require.NoError(t, err)
	done := f.statusByCategory("done")
	_, err = f.issues.SetStatus(f.ctx, x.ID, f.userID, done.ID)
	require.NoError(t, err)

	repA := f.sprintReport(sprintA.ID)
	assert.Equal(t, 0.0, repA.CompletedPoints, "issue was not completed by the end of sprint A")
	assert.Equal(t, int64(0), repA.IssuesCompleted)
	assert.Equal(t, points, repA.CarriedOver, "issue was carried over")
	assert.Equal(t, int64(1), repA.IssuesCarriedOver)

	repB := f.sprintReport(sprintB.ID)
	assert.Equal(t, points, repB.CompletedPoints, "issue was completed in sprint B")
	assert.Equal(t, int64(1), repB.IssuesCompleted)
	assert.Equal(t, int64(0), repB.IssuesCarriedOver)
}
