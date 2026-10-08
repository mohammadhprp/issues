package search_test

import (
	"context"
	"testing"

	"github.com/mohammadhprp/issues/internal/search"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestParseTypes(t *testing.T) {
	assert.Equal(t, []string{"issue", "project", "team", "wiki"}, search.ParseTypes(""))

	assert.Equal(t, []string{"issue", "wiki"}, search.ParseTypes("issue,wiki"))
	// Case, whitespace and duplicates are normalized.
	assert.Equal(t, []string{"issue", "team"}, search.ParseTypes(" Issue , team ,issue"))
	// Unknown types are dropped; a fully unknown filter falls back to all.
	assert.Equal(t, []string{"project"}, search.ParseTypes("bogus,project"))
	assert.Equal(t, []string{"issue", "project", "team", "wiki"}, search.ParseTypes("bogus"))
}

func TestHasType(t *testing.T) {
	assert.True(t, search.HasType([]string{"issue", "wiki"}, "wiki"))
	assert.False(t, search.HasType([]string{"issue"}, "wiki"))
	assert.False(t, search.HasType(nil, "issue"))
}

func TestEscapeLike(t *testing.T) {
	assert.Equal(t, "%100\\%\\_done%", search.EscapeLike("100%_done"))
	assert.Equal(t, "%a\\\\b%", search.EscapeLike(`a\b`))
	assert.Equal(t, "%plain%", search.EscapeLike("plain"))
}

func TestSearchEmptyQueryReturnsEmptyGroups(t *testing.T) {
	// A blank query must short-circuit before any database access.
	svc := search.NewService(nil)
	res, err := svc.Search(context.Background(), "user-1", "   ", nil, 20)
	require.NoError(t, err)
	require.NotNil(t, res)
	assert.Empty(t, res.Issues)
	assert.Empty(t, res.Projects)
	assert.Empty(t, res.Teams)
	assert.Empty(t, res.Wiki)
}
