package wiki_test

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/mohammadhprp/issues/internal/activity"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"github.com/mohammadhprp/issues/internal/project"
	"github.com/mohammadhprp/issues/internal/settings"
	"github.com/mohammadhprp/issues/internal/team"
	"github.com/mohammadhprp/issues/internal/wiki"
	"github.com/mohammadhprp/issues/internal/workspace"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// testDB is opened by TestMain when TEST_DATABASE_URL is set. DB-backed tests skip
// otherwise, keeping `go test ./tests/...` green without a database.
var testDB *db.DB

func TestMain(m *testing.M) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		os.Exit(m.Run())
	}
	ctx := context.Background()
	d, err := db.Open(ctx, url, false, false)
	if err != nil {
		fmt.Fprintf(os.Stderr, "wiki: cannot open TEST_DATABASE_URL: %v\n", err)
		os.Exit(1)
	}
	if err := db.Migrate(ctx, d); err != nil {
		fmt.Fprintf(os.Stderr, "wiki: migrate: %v\n", err)
		d.Close()
		os.Exit(1)
	}
	testDB = d
	code := m.Run()
	d.Close()
	os.Exit(code)
}

func requireDB(t *testing.T) *db.DB {
	t.Helper()
	if testDB == nil {
		t.Skip("set TEST_DATABASE_URL to run DB-backed wiki tests")
	}
	return testDB
}

// fixture is an isolated workspace with an owner and a plain member, plus the domain
// services under test.
type fixture struct {
	t           *testing.T
	ctx         context.Context
	db          *db.DB
	ownerID     string
	memberID    string
	memberName  string
	workspaceID string
	projectID   string

	wiki       *wiki.Service
	teams      *team.Service
	workspaces *workspace.Service
}

func newFixture(t *testing.T) *fixture {
	t.Helper()
	d := requireDB(t)
	ctx := context.Background()
	suffix := strings.ToLower(crypto.RandomHex(4))

	rec := activity.NewRecorder()
	enq := outbox.NewEnqueuer()
	cfg := &config.Config{AppURL: "http://localhost:3000", JWTSecret: "wiki-test-secret", AllowWorkspaceCreation: true}

	f := &fixture{t: t, ctx: ctx, db: d}
	t.Cleanup(f.cleanup)

	f.ownerID = f.createUser("Owner "+suffix, "itest-wiki-"+suffix+"-o@example.test")
	f.memberName = "Member " + suffix
	f.memberID = f.createUser(f.memberName, "itest-wiki-"+suffix+"-m@example.test")

	f.workspaces = workspace.NewService(workspace.NewRepository(d.G), d.G, cfg, enq, settings.New(d.G, cfg), nil)
	ws, err := f.workspaces.Create(ctx, f.ownerID, "Wiki WS "+suffix, "", "itest-wiki-"+suffix)
	require.NoError(t, err)
	f.workspaceID = ws.ID
	_, err = f.workspaces.Invite(ctx, ws.ID, f.ownerID, "itest-wiki-"+suffix+"-m@example.test", "member")
	require.NoError(t, err)

	projects := project.NewService(project.NewRepository(d.G), d.G, rec)
	p, err := projects.Create(ctx, f.ownerID, ws.ID, project.CreateInput{
		Name: "Wiki Project " + suffix,
		Key:  "WT" + strings.ToUpper(suffix[:6]),
	})
	require.NoError(t, err)
	f.projectID = p.ID

	f.wiki = wiki.NewService(wiki.NewRepository(d.G), d.G, rec)
	f.teams = team.NewService(team.NewRepository(d.G), d.G, rec)
	return f
}

func (f *fixture) createUser(name, email string) string {
	f.t.Helper()
	hash, err := crypto.HashPassword("wiki-test-password")
	require.NoError(f.t, err)
	u := &model.User{Email: email, Name: name, PasswordHash: hash, Timezone: "UTC", IsActive: true}
	require.NoError(f.t, auth.NewRepository(f.db.G).CreateUser(f.ctx, u))
	return u.ID
}

func (f *fixture) cleanup() {
	g := f.db.G
	if f.workspaceID != "" {
		g.Exec(`DELETE FROM workspaces WHERE id = ?`, f.workspaceID)
	}
	for _, id := range []string{f.ownerID, f.memberID} {
		if id != "" {
			g.Exec(`DELETE FROM users WHERE id = ?`, id)
		}
	}
}

func (f *fixture) ownerViewer() wiki.Viewer {
	return wiki.Viewer{UserID: f.ownerID, IsAdmin: true}
}

func (f *fixture) memberViewer() wiki.Viewer {
	return wiki.Viewer{UserID: f.memberID}
}

func containsPage(tree []wiki.PageSummary, id string) bool {
	for _, p := range tree {
		if p.ID == id || containsPage(p.Children, id) {
			return true
		}
	}
	return false
}

func rawProject(id string) json.RawMessage { return json.RawMessage(`"` + id + `"`) }

func TestWikiFolderAndTagsRoundTrip(t *testing.T) {
	f := newFixture(t)
	pid := f.projectID

	folder, err := f.wiki.Create(f.ctx, f.ownerID, f.workspaceID, &pid, wiki.CreateInput{
		Title: "Handbook", Kind: wiki.KindFolder, Tags: []string{" docs ", "docs", "", "team"},
	})
	require.NoError(t, err)
	assert.Equal(t, wiki.KindFolder, folder.Kind)
	assert.Nil(t, folder.Body, "a folder has no body")
	assert.Equal(t, []string{"docs", "team"}, folder.Tags)

	page, err := f.wiki.Create(f.ctx, f.ownerID, f.workspaceID, &pid, wiki.CreateInput{
		Title: "Design", Body: "<p>hello</p>", Tags: []string{"design"},
	})
	require.NoError(t, err)
	require.NotNil(t, page.Body)
	assert.Equal(t, []string{"design"}, page.Tags)

	tags := []string{"one", "two"}
	patched, err := f.wiki.Patch(f.ctx, page.ID, wiki.PatchInput{Tags: &tags}, f.ownerViewer())
	require.NoError(t, err)
	assert.Equal(t, []string{"one", "two"}, patched.Tags)

	tree, err := f.wiki.ListTree(f.ctx, f.workspaceID, &pid, f.ownerViewer())
	require.NoError(t, err)
	require.Len(t, tree, 2)
	for _, node := range tree {
		assert.NotNil(t, node.Tags, "tags must never be null")
	}
}

func TestWikiProjectMove(t *testing.T) {
	f := newFixture(t)

	root, err := f.wiki.Create(f.ctx, f.ownerID, f.workspaceID, nil, wiki.CreateInput{Title: "Workspace Page"})
	require.NoError(t, err)
	assert.Nil(t, root.ProjectID)

	moved, err := f.wiki.Patch(f.ctx, root.ID, wiki.PatchInput{ProjectID: rawProject(f.projectID)}, f.ownerViewer())
	require.NoError(t, err)
	require.NotNil(t, moved.ProjectID)
	assert.Equal(t, f.projectID, *moved.ProjectID)

	back, err := f.wiki.Patch(f.ctx, root.ID, wiki.PatchInput{ProjectID: json.RawMessage(`""`)}, f.ownerViewer())
	require.NoError(t, err)
	assert.Nil(t, back.ProjectID)

	moved, err = f.wiki.Patch(f.ctx, root.ID, wiki.PatchInput{ProjectID: rawProject(f.projectID)}, f.ownerViewer())
	require.NoError(t, err)
	require.NotNil(t, moved.ProjectID)

	back, err = f.wiki.Patch(f.ctx, root.ID, wiki.PatchInput{ProjectID: json.RawMessage(`null`)}, f.ownerViewer())
	require.NoError(t, err)
	assert.Nil(t, back.ProjectID)
}

func TestWikiPrivatePageHidesFromMember(t *testing.T) {
	f := newFixture(t)
	pid := f.projectID

	secret, err := f.wiki.Create(f.ctx, f.ownerID, f.workspaceID, &pid, wiki.CreateInput{
		Title: "Secret", Visibility: wiki.VisibilityPrivate,
	})
	require.NoError(t, err)

	ownerTree, err := f.wiki.ListTree(f.ctx, f.workspaceID, &pid, f.ownerViewer())
	require.NoError(t, err)
	assert.True(t, containsPage(ownerTree, secret.ID), "author sees their private page")

	memberTree, err := f.wiki.ListTree(f.ctx, f.workspaceID, &pid, f.memberViewer())
	require.NoError(t, err)
	assert.False(t, containsPage(memberTree, secret.ID), "private page is hidden from other members")

	_, err = f.wiki.Get(f.ctx, secret.ID, f.memberViewer())
	require.Error(t, err)
	e, ok := apperr.As(err)
	require.True(t, ok)
	assert.Equal(t, "not_found", e.Code, "hidden page reports not_found, not forbidden")
	assert.Equal(t, 404, e.Status)
}

func TestWikiUserShareGrantsAccess(t *testing.T) {
	f := newFixture(t)
	pid := f.projectID

	secret, err := f.wiki.Create(f.ctx, f.ownerID, f.workspaceID, &pid, wiki.CreateInput{
		Title: "Shared", Visibility: wiki.VisibilityPrivate,
	})
	require.NoError(t, err)

	share, err := f.wiki.CreateShare(f.ctx, secret.ID, wiki.ShareInput{
		SubjectType: wiki.SubjectUser, SubjectID: f.memberID, Access: wiki.AccessView,
	}, f.ownerViewer())
	require.NoError(t, err)
	assert.Equal(t, f.memberName, share.SubjectName)

	got, err := f.wiki.Get(f.ctx, secret.ID, f.memberViewer())
	require.NoError(t, err)
	assert.Equal(t, secret.ID, got.ID)

	tree, err := f.wiki.ListTree(f.ctx, f.workspaceID, &pid, f.memberViewer())
	require.NoError(t, err)
	assert.True(t, containsPage(tree, secret.ID))
}

func TestWikiTeamVisibility(t *testing.T) {
	f := newFixture(t)
	pid := f.projectID

	tm, err := f.teams.Create(f.ctx, f.ownerID, f.workspaceID, team.CreateInput{Name: "Designers"})
	require.NoError(t, err)
	_, err = f.teams.AddMember(f.ctx, f.ownerID, tm.ID, f.memberID, "member")
	require.NoError(t, err)

	page, err := f.wiki.Create(f.ctx, f.ownerID, f.workspaceID, &pid, wiki.CreateInput{
		Title: "Team Doc", Visibility: wiki.VisibilityTeam,
	})
	require.NoError(t, err)
	_, err = f.wiki.CreateShare(f.ctx, page.ID, wiki.ShareInput{
		SubjectType: wiki.SubjectTeam, SubjectID: tm.ID, Access: wiki.AccessView,
	}, f.ownerViewer())
	require.NoError(t, err)

	_, err = f.wiki.Get(f.ctx, page.ID, f.memberViewer())
	require.NoError(t, err, "member of the shared team can see the page")
}

func TestWikiShareCRUD(t *testing.T) {
	f := newFixture(t)
	pid := f.projectID

	page, err := f.wiki.Create(f.ctx, f.ownerID, f.workspaceID, &pid, wiki.CreateInput{Title: "CRUD"})
	require.NoError(t, err)

	share, err := f.wiki.CreateShare(f.ctx, page.ID, wiki.ShareInput{
		SubjectType: wiki.SubjectUser, SubjectID: f.memberID, Access: wiki.AccessEdit,
	}, f.ownerViewer())
	require.NoError(t, err)
	assert.Equal(t, wiki.AccessEdit, share.Access)

	_, err = f.wiki.CreateShare(f.ctx, page.ID, wiki.ShareInput{
		SubjectType: wiki.SubjectUser, SubjectID: f.memberID,
	}, f.ownerViewer())
	require.Error(t, err)
	e, ok := apperr.As(err)
	require.True(t, ok)
	assert.Equal(t, "share_exists", e.Code)

	rows, err := f.wiki.ListShares(f.ctx, page.ID, f.ownerViewer())
	require.NoError(t, err)
	require.Len(t, rows, 1)
	assert.Equal(t, f.memberID, rows[0].SubjectID)
	assert.Equal(t, f.memberName, rows[0].SubjectName)

	require.NoError(t, f.wiki.DeleteShare(f.ctx, page.ID, share.ID, f.ownerViewer()))
	rows, err = f.wiki.ListShares(f.ctx, page.ID, f.ownerViewer())
	require.NoError(t, err)
	assert.Empty(t, rows)

	err = f.wiki.DeleteShare(f.ctx, page.ID, share.ID, f.ownerViewer())
	require.Error(t, err)

	_, err = f.wiki.CreateShare(f.ctx, page.ID, wiki.ShareInput{
		SubjectType: "group", SubjectID: f.memberID,
	}, f.ownerViewer())
	require.Error(t, err)
}

func TestWikiVisibilityChangeRequiresAuthorOrAdmin(t *testing.T) {
	f := newFixture(t)
	pid := f.projectID

	page, err := f.wiki.Create(f.ctx, f.ownerID, f.workspaceID, &pid, wiki.CreateInput{Title: "Workspace Page"})
	require.NoError(t, err)

	private := wiki.VisibilityPrivate
	_, err = f.wiki.Patch(f.ctx, page.ID, wiki.PatchInput{Visibility: &private}, f.memberViewer())
	require.Error(t, err)
	e, ok := apperr.As(err)
	require.True(t, ok)
	assert.Equal(t, "forbidden", e.Code)

	updated, err := f.wiki.Patch(f.ctx, page.ID, wiki.PatchInput{Visibility: &private}, f.ownerViewer())
	require.NoError(t, err)
	assert.Equal(t, wiki.VisibilityPrivate, updated.Visibility)
}
