package report_test

import (
	"testing"
	"time"

	"github.com/mohammadhprp/issues/internal/report"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func day(y int, m time.Month, d int) time.Time {
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

func TestParseRangeEmpty(t *testing.T) {
	rng, err := report.ParseRange("", "", "", time.Now())
	require.NoError(t, err)
	assert.Nil(t, rng.From)
	assert.Nil(t, rng.To)
}

func TestParseRangeDays(t *testing.T) {
	now := time.Date(2026, time.May, 15, 12, 30, 0, 0, time.UTC)
	rng, err := report.ParseRange("7d", "", "", now)
	require.NoError(t, err)
	require.NotNil(t, rng.From)
	require.NotNil(t, rng.To)
	assert.Equal(t, day(2026, time.May, 8), rng.From.UTC())
	assert.Equal(t, day(2026, time.May, 15), rng.To.UTC().Truncate(24*time.Hour))
	assert.Equal(t, 23, rng.To.UTC().Hour())
}

func TestParseRangeQuarter(t *testing.T) {
	now := time.Date(2026, time.May, 15, 12, 0, 0, 0, time.UTC)
	rng, err := report.ParseRange("quarter", "", "", now)
	require.NoError(t, err)
	require.NotNil(t, rng.From)
	assert.Equal(t, day(2026, time.April, 1), rng.From.UTC())
}

func TestParseRangeCustom(t *testing.T) {
	rng, err := report.ParseRange("custom", "2026-01-01", "2026-01-31", time.Now())
	require.NoError(t, err)
	require.NotNil(t, rng.From)
	require.NotNil(t, rng.To)
	assert.Equal(t, day(2026, time.January, 1), rng.From.UTC())
	assert.Equal(t, day(2026, time.January, 31), rng.To.UTC().Truncate(24*time.Hour)) // end of Jan 31

	_, err = report.ParseRange("custom", "2026-02-01", "2026-01-01", time.Now())
	assert.Error(t, err)

	_, err = report.ParseRange("fortnight", "", "", time.Now())
	assert.Error(t, err)

	_, err = report.ParseRange("custom", "not-a-date", "", time.Now())
	assert.Error(t, err)
}

func TestRatio(t *testing.T) {
	assert.Equal(t, 0.0, report.Ratio(0, 0))
	assert.Equal(t, 0.5, report.Ratio(1, 2))
	assert.Equal(t, 1.0, report.Ratio(3, 3))
}

func TestBuildBurndownIdeal(t *testing.T) {
	start, end := day(2026, time.February, 1), day(2026, time.February, 5)
	points := report.BuildBurndown(20, 8, &start, &end, nil, day(2026, time.February, 5))
	require.Len(t, points, 5)
	assert.Equal(t, "2026-02-01", points[0].Date)
	assert.Equal(t, 20.0, points[0].Ideal)
	assert.Equal(t, 20.0, points[0].Remaining)
	assert.Equal(t, 12.0, points[4].Remaining)
	assert.Equal(t, 8.0, points[4].Completed)
	assert.Equal(t, 0.0, points[4].Ideal)
}

func TestBuildBurndownSnapshots(t *testing.T) {
	start, end := day(2026, time.April, 1), day(2026, time.April, 3)
	snaps := []report.Snapshot{
		{Date: day(2026, time.April, 1), Total: 13, Completed: 0, Remaining: 13},
		{Date: day(2026, time.April, 2), Total: 13, Completed: 5, Remaining: 8},
		{Date: day(2026, time.April, 3), Total: 13, Completed: 13, Remaining: 0},
	}
	points := report.BuildBurndown(13, 13, &start, &end, snaps, day(2026, time.April, 3))
	require.Len(t, points, 3)
	assert.Equal(t, 13.0, points[0].Ideal)
	assert.Equal(t, 6.5, points[1].Ideal)
	assert.Equal(t, 0.0, points[2].Remaining)
}

func TestIdealAt(t *testing.T) {
	assert.Equal(t, 20.0, report.IdealAt(20, 0, 5))
	assert.Equal(t, 0.0, report.IdealAt(20, 4, 5))
	assert.Equal(t, 0.0, report.IdealAt(20, 0, 1))
}

func TestCSVTables(t *testing.T) {
	team := &report.TeamReport{Members: []report.TeamMember{
		{Name: "Ada", Assigned: 3, Completed: 2, Open: 1, Overdue: 0, StoryPointsCompleted: 5},
	}}
	tbl := report.CSVTeam(team)
	assert.Equal(t, []string{"member", "assigned", "completed", "open", "overdue", "story_points_completed", "avg_cycle_time_hours"}, tbl.Headers)
	require.Len(t, tbl.Rows, 1)
	assert.Equal(t, []string{"Ada", "3", "2", "1", "0", "5.00", ""}, tbl.Rows[0])

	epics := report.CSVEpics(&report.EpicsReport{Epics: []report.EpicReport{{Key: "ENG-1", Title: "Epic", Open: 1, Closed: 1, Total: 2, Progress: 0.5}}})
	require.Len(t, epics.Rows, 1)
	assert.Equal(t, "0.50", epics.Rows[0][5])

	ws := report.CSVWorkspace(&report.WorkspaceOverview{Projects: []report.ProjectStat{{Name: "Platform", Key: "PLT", Open: 4, Completed: 1, Overdue: 2}}})
	require.Len(t, ws.Rows, 1)
	assert.Equal(t, []string{"Platform", "PLT", "4", "1", "2"}, ws.Rows[0])
}
