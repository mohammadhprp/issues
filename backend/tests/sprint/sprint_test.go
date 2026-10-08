package sprint_test

import (
	"testing"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/sprint"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func day(y int, m time.Month, d int) time.Time {
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

func TestIdealAt(t *testing.T) {
	assert.Equal(t, 20.0, sprint.IdealAt(20, 0, 5))
	assert.Equal(t, 15.0, sprint.IdealAt(20, 1, 5))
	assert.Equal(t, 10.0, sprint.IdealAt(20, 2, 5))
	assert.Equal(t, 5.0, sprint.IdealAt(20, 3, 5))
	assert.Equal(t, 0.0, sprint.IdealAt(20, 4, 5))
	// Degenerate ranges never divide by zero.
	assert.Equal(t, 0.0, sprint.IdealAt(20, 0, 1))
	assert.Equal(t, 0.0, sprint.IdealAt(20, 0, 0))
	// Out-of-range indices are clamped.
	assert.Equal(t, 20.0, sprint.IdealAt(20, -3, 5))
	assert.Equal(t, 0.0, sprint.IdealAt(20, 99, 5))
}

func TestSprintDays(t *testing.T) {
	start, end := day(2026, time.January, 1), day(2026, time.January, 5)
	days := sprint.SprintDays(&start, &end, day(2026, time.January, 10), false)
	require.Len(t, days, 5)
	assert.Equal(t, "2026-01-01", days[0].Format("2006-01-02"))
	assert.Equal(t, "2026-01-05", days[4].Format("2006-01-02"))

	// Capping an active sprint at today truncates the series.
	days = sprint.SprintDays(&start, &end, day(2026, time.January, 3), true)
	require.Len(t, days, 3)
	assert.Equal(t, "2026-01-03", days[2].Format("2006-01-02"))

	// A reversed range yields no days rather than panicking.
	days = sprint.SprintDays(&end, &start, day(2026, time.January, 3), false)
	assert.Empty(t, days)

	// Nil dates yield no days.
	assert.Empty(t, sprint.SprintDays(nil, nil, time.Now(), false))
}

func TestBuildBurndownIdealFallback(t *testing.T) {
	start, end := day(2026, time.February, 1), day(2026, time.February, 5)
	bd := sprint.BuildBurndown(20, 8, &start, &end, nil, day(2026, time.February, 5))

	require.Len(t, bd.Points, 5)
	assert.Equal(t, "2026-02-01", bd.Points[0].Date)
	assert.Equal(t, 20.0, bd.Points[0].Remaining)
	assert.Equal(t, 0.0, bd.Points[0].Completed)
	assert.Equal(t, 20.0, bd.Points[0].Ideal)

	// The final point reflects actual completion, not the ideal line.
	assert.Equal(t, 12.0, bd.Points[4].Remaining)
	assert.Equal(t, 8.0, bd.Points[4].Completed)
	assert.Equal(t, 0.0, bd.Points[4].Ideal)
}

func TestBuildBurndownClampsNegativeRemaining(t *testing.T) {
	start, end := day(2026, time.March, 1), day(2026, time.March, 2)
	bd := sprint.BuildBurndown(5, 9, &start, &end, nil, day(2026, time.March, 2))
	require.Len(t, bd.Points, 2)
	assert.Equal(t, 0.0, bd.Points[1].Remaining)
	assert.Equal(t, 5.0, bd.Points[1].Completed)
}

func TestBuildBurndownUsesSnapshots(t *testing.T) {
	start, end := day(2026, time.April, 1), day(2026, time.April, 3)
	snaps := []model.SprintMetricSnapshot{
		{SnapshotDate: day(2026, time.April, 1), TotalPoints: 13, CompletedPoints: 0, RemainingPoints: 13},
		{SnapshotDate: day(2026, time.April, 2), TotalPoints: 13, CompletedPoints: 5, RemainingPoints: 8},
		{SnapshotDate: day(2026, time.April, 3), TotalPoints: 13, CompletedPoints: 13, RemainingPoints: 0},
	}
	bd := sprint.BuildBurndown(13, 13, &start, &end, snaps, day(2026, time.April, 3))
	require.Len(t, bd.Points, 3)
	assert.Equal(t, 13.0, bd.Points[0].Remaining)
	assert.Equal(t, 8.0, bd.Points[1].Remaining)
	assert.Equal(t, 0.0, bd.Points[2].Remaining)
	assert.Equal(t, 13.0, bd.Points[0].Ideal)
	assert.Equal(t, 6.5, bd.Points[1].Ideal)
	assert.Equal(t, 0.0, bd.Points[2].Ideal)
}

func TestBuildBurndownWithoutDates(t *testing.T) {
	bd := sprint.BuildBurndown(10, 0, nil, nil, nil, time.Now())
	assert.Empty(t, bd.Points)
}

func TestParseMoveTarget(t *testing.T) {
	kind, id, err := sprint.ParseMoveTarget("backlog")
	require.NoError(t, err)
	assert.Equal(t, "backlog", kind)
	assert.Nil(t, id)

	kind, id, err = sprint.ParseMoveTarget("")
	require.NoError(t, err)
	assert.Equal(t, "backlog", kind)

	kind, _, err = sprint.ParseMoveTarget("next_sprint")
	require.NoError(t, err)
	assert.Equal(t, "next_sprint", kind)

	kind, id, err = sprint.ParseMoveTarget("sprint:abc-123")
	require.NoError(t, err)
	assert.Equal(t, "sprint", kind)
	require.NotNil(t, id)
	assert.Equal(t, "abc-123", *id)

	_, _, err = sprint.ParseMoveTarget("sprint:")
	assert.Error(t, err)
	_, _, err = sprint.ParseMoveTarget("nowhere")
	assert.Error(t, err)
}

func TestValidateDates(t *testing.T) {
	start, end := day(2026, time.January, 1), day(2026, time.January, 5)
	require.NoError(t, sprint.ValidateDates(&start, &end))
	require.NoError(t, sprint.ValidateDates(&start, &start))
	assert.Error(t, sprint.ValidateDates(&end, &start))
	assert.Error(t, sprint.ValidateDates(nil, &end))
	assert.Error(t, sprint.ValidateDates(&start, nil))
}

func TestUniqueStrings(t *testing.T) {
	got := sprint.UniqueStrings([]string{"a", "b", "a", "", "c", "b"})
	assert.Equal(t, []string{"a", "b", "c"}, got)
}
