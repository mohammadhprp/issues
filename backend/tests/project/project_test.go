package project_test

import (
	"net/http"
	"testing"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/project"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDefaultStatuses(t *testing.T) {
	specs := project.DefaultStatuses()
	require.Len(t, specs, 5)

	assert.Equal(t, "Backlog", specs[0].Name)
	assert.Equal(t, "backlog", specs[0].Category)
	assert.True(t, specs[0].IsDefault, "Backlog is the default status")
	assert.Equal(t, 0, specs[0].Position)

	assert.Equal(t, "Todo", specs[1].Name)
	assert.Equal(t, "todo", specs[1].Category)
	assert.Equal(t, "In Progress", specs[2].Name)
	assert.Equal(t, "in_progress", specs[2].Category)
	assert.Equal(t, "In Review", specs[3].Name)
	assert.Equal(t, "review", specs[3].Category)
	assert.Equal(t, "Done", specs[4].Name)
	assert.Equal(t, "done", specs[4].Category)
	assert.True(t, specs[4].IsTerminal, "Done is terminal")

	positions := map[int]bool{}
	terminals := 0
	for i, s := range specs {
		assert.Equal(t, i, s.Position, "positions are sequential")
		assert.False(t, positions[s.Position], "positions are unique")
		positions[s.Position] = true
		assert.True(t, project.ValidCategory(s.Category), "category %q is valid", s.Category)
		assert.NotEmpty(t, s.Color)
		if s.IsTerminal {
			terminals++
			assert.True(t, project.TerminalCapable(s.Category), "only done/canceled can be terminal")
		}
	}
	assert.Equal(t, 1, terminals, "exactly one terminal status by default")
}

func TestNormalizeProjectKey(t *testing.T) {
	cases := []struct {
		in   string
		want string
		ok   bool
	}{
		{"ENG", "ENG", true},
		{"eng", "ENG", true},
		{" eng ", "ENG", true},
		{"ab12", "AB12", true},
		{"A1", "A1", true},
		{"ABCDEFGHIJ", "ABCDEFGHIJ", true},
		{"", "", false},
		{"A", "", false},
		{"ABCDEFGHIJK", "", false},
		{"EN-G", "", false},
		{"EN G", "", false},
		{"ENG_1", "", false},
		{"ENG.", "", false},
	}
	for _, c := range cases {
		got, err := project.NormalizeProjectKey(c.in)
		if c.ok {
			require.NoError(t, err, "input %q", c.in)
			assert.Equal(t, c.want, got, "input %q", c.in)
		} else {
			assert.Error(t, err, "input %q", c.in)
		}
	}
}

func TestValidCategory(t *testing.T) {
	for _, c := range []string{"backlog", "todo", "in_progress", "review", "done", "canceled"} {
		assert.True(t, project.ValidCategory(c), "category %q", c)
	}
	for _, c := range []string{"", "in-progress", "DONE", "archived", "review "} {
		assert.False(t, project.ValidCategory(c), "category %q", c)
	}
}

func TestTerminalCapable(t *testing.T) {
	assert.True(t, project.TerminalCapable("done"))
	assert.True(t, project.TerminalCapable("canceled"))
	assert.False(t, project.TerminalCapable("backlog"))
	assert.False(t, project.TerminalCapable("todo"))
	assert.False(t, project.TerminalCapable("in_progress"))
	assert.False(t, project.TerminalCapable("review"))
	assert.False(t, project.TerminalCapable(""))
}

func TestValidProjectRole(t *testing.T) {
	for _, r := range []string{"admin", "manager", "product_owner", "member"} {
		assert.True(t, project.ValidProjectRole(r), "role %q", r)
	}
	for _, r := range []string{"", "owner", "ADMIN", "viewer"} {
		assert.False(t, project.ValidProjectRole(r), "role %q", r)
	}
}

func TestOrderStatuses(t *testing.T) {
	rows := []model.ProjectStatus{
		{Base: model.Base{ID: "a"}, Name: "Backlog"},
		{Base: model.Base{ID: "b"}, Name: "Todo"},
		{Base: model.Base{ID: "c"}, Name: "Done"},
	}

	ordered, err := project.OrderStatuses(rows, []string{"c", "a", "b"})
	require.NoError(t, err)
	require.Len(t, ordered, 3)
	assert.Equal(t, []string{"c", "a", "b"},
		[]string{ordered[0].ID, ordered[1].ID, ordered[2].ID})

	// Empty input is a valid no-op.
	empty, err := project.OrderStatuses(nil, nil)
	require.NoError(t, err)
	assert.Empty(t, empty)

	cases := []struct {
		name string
		ids  []string
	}{
		{"missing id", []string{"a", "b"}},
		{"extra id", []string{"a", "b", "c", "d"}},
		{"unknown id", []string{"a", "b", "z"}},
		{"duplicate id", []string{"a", "a", "c"}},
		{"nil ids", nil},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := project.OrderStatuses(rows, tc.ids)
			require.Error(t, err)
			ae, ok := apperr.As(err)
			require.True(t, ok, "expected a typed app error")
			assert.Equal(t, "invalid_status", ae.Code)
			assert.Equal(t, http.StatusBadRequest, ae.Status)
		})
	}
}
