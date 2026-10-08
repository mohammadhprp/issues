package wiki_test

import (
	"testing"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/wiki"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func page(id string, parent *string, pos float64) model.WikiPage {
	return model.WikiPage{Base: model.Base{ID: id}, Title: id, ParentID: parent, Position: pos}
}

func sp(s string) *string { return &s }

func TestBuildTree(t *testing.T) {
	pages := []model.WikiPage{
		page("A", nil, 1000),
		page("A1", sp("A"), 1000),
		page("A1a", sp("A1"), 1000),
		page("B", nil, 2000),
		page("A2", sp("A"), 2000),
	}
	tree := wiki.BuildTree(pages, nil)
	require.Len(t, tree, 2)
	assert.Equal(t, "A", tree[0].ID)
	assert.Equal(t, "B", tree[1].ID)
	require.Len(t, tree[0].Children, 2)
	assert.Equal(t, "A1", tree[0].Children[0].ID)
	assert.Equal(t, "A2", tree[0].Children[1].ID)
	require.Len(t, tree[0].Children[0].Children, 1)
	assert.Equal(t, "A1a", tree[0].Children[0].Children[0].ID)
}

func TestBuildTreeOrphanBecomesRoot(t *testing.T) {
	// A page whose parent is missing (deleted) must not disappear.
	pages := []model.WikiPage{page("X", sp("missing"), 1000)}
	tree := wiki.BuildTree(pages, nil)
	require.Len(t, tree, 1)
	assert.Equal(t, "X", tree[0].ID)
}

func TestBuildTreeAuthor(t *testing.T) {
	p := page("A", nil, 1000)
	p.AuthorID = sp("u1")
	users := map[string]wiki.UserRef{"u1": {ID: "u1", Name: "Ada"}}
	tree := wiki.BuildTree([]model.WikiPage{p}, users)
	require.Len(t, tree, 1)
	require.NotNil(t, tree[0].Author)
	assert.Equal(t, "Ada", tree[0].Author.Name)
}

func TestWouldCycle(t *testing.T) {
	pages := []model.WikiPage{
		page("A", nil, 1000),
		page("B", sp("A"), 1000),
		page("C", sp("B"), 1000),
	}
	// Moving A under its descendant C would cycle.
	assert.True(t, wiki.WouldCycle(pages, "A", "C"))
	assert.True(t, wiki.WouldCycle(pages, "A", "B"))
	// Moving A under itself is a cycle.
	assert.True(t, wiki.WouldCycle(pages, "A", "A"))
	// Moving C under A is fine.
	assert.False(t, wiki.WouldCycle(pages, "C", "A"))
	// Unknown parent is not a cycle.
	assert.False(t, wiki.WouldCycle(pages, "A", "nope"))
	// Empty inputs are safe.
	assert.False(t, wiki.WouldCycle(pages, "", "A"))
	assert.False(t, wiki.WouldCycle(pages, "A", ""))
}

func TestHTMLToText(t *testing.T) {
	got := wiki.HTMLToText(`<h1>Hello</h1><p>World &amp; <b>friends</b></p>`)
	assert.Equal(t, "Hello World & friends", got)

	assert.Equal(t, "Hi", wiki.HTMLToText(`<script>alert(1)</script>Hi`))
	assert.Equal(t, "styled", wiki.HTMLToText(`<style>.x{color:red}</style>styled`))
	assert.Equal(t, "a b", wiki.HTMLToText("a&nbsp;b"))
	assert.Equal(t, "line one line two", wiki.HTMLToText("line one\n\n  line two"))
	assert.Equal(t, "", wiki.HTMLToText("<div></div>"))
}

func TestLikePatternEscapesWildcards(t *testing.T) {
	assert.Equal(t, "%a\\%b\\_c\\\\d%", wiki.LikePattern(`a%b_c\d`))
	assert.Equal(t, "%hello%", wiki.LikePattern("hello"))
}

func TestSameProject(t *testing.T) {
	a, b := "p1", "p1"
	c := "p2"
	assert.True(t, wiki.SameProject(&a, &b))
	assert.False(t, wiki.SameProject(&a, &c))
	assert.True(t, wiki.SameProject(nil, nil))
	assert.False(t, wiki.SameProject(&a, nil))
}
