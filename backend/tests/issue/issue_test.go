package issue_test

import (
	"net/url"
	"testing"
	"time"

	"github.com/mohammadhprp/issues/internal/issue"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestFormatIssueKey(t *testing.T) {
	assert.Equal(t, "ENG-123", issue.FormatIssueKey("ENG", 123))
	assert.Equal(t, "ENG-1", issue.FormatIssueKey(" eng ", 1))
	assert.Equal(t, "PROJ2-42", issue.FormatIssueKey("proj2", 42))
}

func TestParseIssueKey(t *testing.T) {
	tests := []struct {
		ref     string
		wantKey string
		wantNum int64
		wantOK  bool
	}{
		{"ENG-123", "ENG", 123, true},
		{"eng-7", "ENG", 7, true},
		{"  eng-7  ", "ENG", 7, true},
		{"A-1", "A", 1, true},
		{"PROJ2-100", "PROJ2", 100, true},
		{"ENG-0", "", 0, false},
		{"ENG-", "", 0, false},
		{"-123", "", 0, false},
		{"ENG-abc", "", 0, false},
		{"1ENG-2", "", 0, false},
		{"ENG_1-2", "", 0, false},
		{"", "", 0, false},
	}
	for _, tc := range tests {
		key, num, ok := issue.ParseIssueKey(tc.ref)
		assert.Equal(t, tc.wantOK, ok, "ref=%q", tc.ref)
		if tc.wantOK {
			assert.Equal(t, tc.wantKey, key, "ref=%q", tc.ref)
			assert.Equal(t, tc.wantNum, num, "ref=%q", tc.ref)
		}
	}
}

func TestLooksLikeIssueKey(t *testing.T) {
	assert.True(t, issue.LooksLikeIssueKey("ENG-123"))
	assert.False(t, issue.LooksLikeIssueKey("not-a-key"))
	assert.False(t, issue.LooksLikeIssueKey("8f14e45f-ceea-467a-9c1e-1c2a3b4c5d6e"))
}

func TestComputePosition(t *testing.T) {
	before := 1000.0
	after := 2000.0

	// Both neighbours: midpoint.
	assert.Equal(t, 1500.0, issue.ComputePosition(&before, &after, 5000))
	// Only before: append after it.
	assert.Equal(t, 2000.0, issue.ComputePosition(&before, nil, 5000))
	// Only after: prepend before it.
	assert.Equal(t, 1000.0, issue.ComputePosition(nil, &after, 5000))
	// Neither: append after the current maximum.
	assert.Equal(t, 6000.0, issue.ComputePosition(nil, nil, 5000))
	// Empty column append.
	assert.Equal(t, 1000.0, issue.ComputePosition(nil, nil, 0))
}

func TestMidpointAndRenormalize(t *testing.T) {
	assert.Equal(t, 1500.0, issue.Midpoint(1000, 2000))
	assert.False(t, issue.NeedsRenormalize(1000, 1001, 1000.5))
	assert.True(t, issue.NeedsRenormalize(1000, 1001, 1000)) // collides with lower bound
	assert.True(t, issue.NeedsRenormalize(1000, 1001, 1001)) // collides with upper bound
	assert.True(t, issue.NeedsRenormalize(1000, 2000, 1000)) // collides with lower bound
	assert.True(t, issue.NeedsRenormalize(1000, 2000, 2000)) // collides with upper bound
	assert.False(t, issue.NeedsRenormalize(1000, 2000, 1500))

	positions := issue.Renormalize(3)
	assert.Equal(t, []float64{1000, 2000, 3000}, positions)
	assert.Empty(t, issue.Renormalize(0))
}

func TestCompletedAtFor(t *testing.T) {
	now := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	existing := time.Date(2025, 12, 1, 0, 0, 0, 0, time.UTC)

	// Entering terminal without an existing timestamp stamps now.
	got := issue.CompletedAtFor(true, nil, now)
	require.NotNil(t, got)
	assert.Equal(t, now, *got)

	// Entering terminal with an existing timestamp preserves it.
	got = issue.CompletedAtFor(true, &existing, now)
	require.NotNil(t, got)
	assert.Equal(t, existing, *got)

	// Leaving terminal clears it.
	assert.Nil(t, issue.CompletedAtFor(false, &existing, now))
	assert.Nil(t, issue.CompletedAtFor(false, nil, now))
}

func TestParseSort(t *testing.T) {
	spec, err := issue.ParseSort("")
	require.NoError(t, err)
	assert.Equal(t, "updated_at", spec.Column)
	assert.Equal(t, "desc", spec.Dir)
	assert.True(t, spec.CursorSafe)

	spec, err = issue.ParseSort("position")
	require.NoError(t, err)
	assert.Equal(t, "position", spec.Column)
	assert.Equal(t, "asc", spec.Dir)
	assert.True(t, spec.CursorSafe)

	spec, err = issue.ParseSort("-created_at")
	require.NoError(t, err)
	assert.Equal(t, "created_at", spec.Column)
	assert.Equal(t, "desc", spec.Dir)

	// Nullable columns are sortable but not cursor-safe.
	spec, err = issue.ParseSort("due_date")
	require.NoError(t, err)
	assert.False(t, spec.CursorSafe)

	_, err = issue.ParseSort("; DROP TABLE issues")
	assert.Error(t, err)
}

func TestParseFilters(t *testing.T) {
	v := url.Values{}
	v.Set("priority", "high,urgent")
	v.Set("type", "bug")
	v.Set("assignee", "me")
	v.Set("sprint", "none")
	v.Set("due", "this_week")
	v.Set("q", "  login  ")
	v.Set("sort", "-created_at")
	v.Set("limit", "500")

	f, err := issue.ParseFilters(v)
	require.NoError(t, err)
	assert.Equal(t, []string{"high", "urgent"}, f.Priority)
	assert.Equal(t, []string{"bug"}, f.Type)
	assert.Equal(t, "me", f.Assignee)
	assert.Equal(t, "none", f.Sprint)
	assert.Equal(t, "this_week", f.Due)
	assert.Equal(t, "login", f.Q)
	assert.Equal(t, "created_at", f.Sort.Column)
	assert.Equal(t, 200, f.Limit) // clamped

	// Status UUID vs category.
	v = url.Values{}
	v.Set("status", "8f14e45f-ceea-467a-9c1e-1c2a3b4c5d6e")
	f, err = issue.ParseFilters(v)
	require.NoError(t, err)
	assert.Equal(t, "8f14e45f-ceea-467a-9c1e-1c2a3b4c5d6e", f.StatusID)
	assert.Empty(t, f.StatusCategory)

	v = url.Values{}
	v.Set("status", "in_progress")
	f, err = issue.ParseFilters(v)
	require.NoError(t, err)
	assert.Empty(t, f.StatusID)
	assert.Equal(t, "in_progress", f.StatusCategory)

	// Range parsing flips Due to "range".
	v = url.Values{}
	v.Set("due_from", "2026-01-01")
	v.Set("due_to", "2026-01-31")
	f, err = issue.ParseFilters(v)
	require.NoError(t, err)
	assert.Equal(t, "range", f.Due)
	require.NotNil(t, f.DueFrom)
	require.NotNil(t, f.DueTo)
	assert.Equal(t, 2026, f.DueFrom.Year())

	// Invalid values are rejected.
	_, err = issue.ParseFilters(url.Values{"priority": {"nope"}})
	assert.Error(t, err)
	_, err = issue.ParseFilters(url.Values{"due": {"yesterday"}})
	assert.Error(t, err)
	_, err = issue.ParseFilters(url.Values{"due_from": {"not-a-date"}})
	assert.Error(t, err)
	_, err = issue.ParseFilters(url.Values{"limit": {"-1"}})
	assert.Error(t, err)
}

func TestStripHTML(t *testing.T) {
	assert.Equal(t, "", issue.StripHTML(""))
	assert.Equal(t, "hello world", issue.StripHTML("<p>hello</p> <p>world</p>"))
	assert.Equal(t, "a & b", issue.StripHTML("<b>a</b> &amp; <i>b</i>"))
	assert.Equal(t, "line one line two", issue.StripHTML("<div>line\none</div><div>line two</div>"))
	assert.Equal(t, "x", issue.StripHTML("  <span> x </span>  "))
}

func TestInverseRelation(t *testing.T) {
	assert.Equal(t, "blocked_by", issue.InverseRelation("blocks"))
	assert.Equal(t, "blocks", issue.InverseRelation("blocked_by"))
	assert.Equal(t, "duplicated_by", issue.InverseRelation("duplicates"))
	assert.Equal(t, "child", issue.InverseRelation("parent"))
	assert.Equal(t, "parent", issue.InverseRelation("child"))
	assert.Equal(t, "relates_to", issue.InverseRelation("relates_to"))
	assert.Equal(t, "relates_to", issue.InverseRelation("unknown"))
}
