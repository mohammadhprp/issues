// Package integrationdb_test contains DB-backed integration tests. They exercise the
// real domain services against a live PostgreSQL instance, creating their own isolated
// user/workspace/project per run and cleaning it up afterwards.
//
// The tests are skipped unless TEST_DATABASE_URL is set, so the default `go test
// ./tests/...` gate stays green without a database:
//
//	TEST_DATABASE_URL='postgres://issues:issues@localhost:5433/issues?sslmode=disable' \
//	    go test ./tests/integrationdb/... -v
package integrationdb_test

import (
	"context"
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/mohammadhprp/issues/internal/activity"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/issue"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"github.com/mohammadhprp/issues/internal/project"
	"github.com/mohammadhprp/issues/internal/settings"
	"github.com/mohammadhprp/issues/internal/sprint"
	"github.com/mohammadhprp/issues/internal/wiki"
	"github.com/mohammadhprp/issues/internal/workspace"
	"github.com/stretchr/testify/require"
)

// testDB is the shared connection opened by TestMain. It stays nil when
// TEST_DATABASE_URL is unset, in which case every test skips.
var testDB *db.DB

func TestMain(m *testing.M) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		// No database configured: run the suite so each test can skip itself.
		os.Exit(m.Run())
	}

	ctx := context.Background()
	d, err := db.Open(ctx, url, false, false)
	if err != nil {
		fmt.Fprintf(os.Stderr, "integrationdb: cannot open TEST_DATABASE_URL: %v\n", err)
		os.Exit(1)
	}
	if err := db.Migrate(ctx, d); err != nil {
		fmt.Fprintf(os.Stderr, "integrationdb: migrate: %v\n", err)
		d.Close()
		os.Exit(1)
	}

	testDB = d
	code := m.Run()
	d.Close()
	os.Exit(code)
}

// requireDB returns the shared connection, skipping the test when no database is
// configured.
func requireDB(t *testing.T) *db.DB {
	t.Helper()
	if testDB == nil {
		t.Skip("set TEST_DATABASE_URL to run DB-backed integration tests")
	}
	return testDB
}

// fixture is an isolated user + workspace + project (plus the domain services under
// test) that is torn down via t.Cleanup.
type fixture struct {
	t           *testing.T
	ctx         context.Context
	db          *db.DB
	userID      string
	workspaceID string
	projectID   string
	projectKey  string

	workspaces *workspace.Service
	objects    *recordingObjects
	projects   *project.Service
	issues     *issue.Service
	sprints    *sprint.Service
	wikis      *wiki.Service
}

// newFixture creates a uniquely-named user, workspace and project through the real
// services and registers cleanup. Tests never depend on seed rows.
func newFixture(t *testing.T) *fixture {
	t.Helper()
	d := requireDB(t)
	ctx := context.Background()
	suffix := strings.ToLower(crypto.RandomHex(4)) // 8 hex chars

	rec := activity.NewRecorder()
	enq := outbox.NewEnqueuer()
	cfg := &config.Config{AppURL: "http://localhost:3000", JWTSecret: "integration-test-secret", AllowWorkspaceCreation: true}

	f := &fixture{t: t, ctx: ctx, db: d}
	t.Cleanup(f.cleanup)

	authRepo := auth.NewRepository(d.G)
	hash, err := crypto.HashPassword("integration-test-password")
	require.NoError(t, err)
	u := &model.User{
		Email:        "itest-" + suffix + "@example.test",
		Name:         "Integration " + suffix,
		PasswordHash: hash,
		Timezone:     "UTC",
		IsActive:     true,
	}
	require.NoError(t, authRepo.CreateUser(ctx, u))
	f.userID = u.ID

	f.objects = &recordingObjects{}
	f.workspaces = workspace.NewService(workspace.NewRepository(d.G), d.G, cfg, enq, settings.New(d.G, cfg), f.objects)
	ws, err := f.workspaces.Create(ctx, u.ID, "Integration WS "+suffix, "", "itest-"+suffix)
	require.NoError(t, err)
	f.workspaceID = ws.ID

	f.projects = project.NewService(project.NewRepository(d.G), d.G, rec)
	f.projectKey = "IT" + strings.ToUpper(suffix[:6])
	p, err := f.projects.Create(ctx, u.ID, ws.ID, project.CreateInput{
		Name: "Integration Project " + suffix,
		Key:  f.projectKey,
	})
	require.NoError(t, err)
	f.projectID = p.ID

	f.issues = issue.NewService(issue.NewRepository(d.G), d.G, rec, enq)
	f.sprints = sprint.NewService(sprint.NewRepository(d.G), d.G, rec, enq)
	f.wikis = wiki.NewService(wiki.NewRepository(d.G), d.G, rec)
	return f
}

// cleanup removes everything the fixture created. Deleting the workspace cascades to
// its projects, issues, sprints, wiki pages and files; outbox rows have no foreign key
// so they are removed explicitly first.
func (f *fixture) cleanup() {
	g := f.db.G
	if f.projectID != "" {
		g.Exec(`DELETE FROM outbox_events WHERE aggregate_id IN (
			SELECT id FROM issues WHERE project_id = ?
			UNION ALL
			SELECT id FROM sprints WHERE project_id = ?)`, f.projectID, f.projectID)
	}
	if f.workspaceID != "" {
		g.Exec(`DELETE FROM workspaces WHERE id = ?`, f.workspaceID)
	}
	if f.userID != "" {
		g.Exec(`DELETE FROM users WHERE id = ?`, f.userID)
	}
}

// statusByCategory returns the project's workflow status for a category.
func (f *fixture) statusByCategory(category string) project.StatusDTO {
	f.t.Helper()
	statuses, err := f.projects.ListStatuses(f.ctx, f.projectID)
	require.NoError(f.t, err)
	for _, s := range statuses {
		if s.Category == category {
			return s
		}
	}
	f.t.Fatalf("no project status with category %q", category)
	return project.StatusDTO{}
}

// createIssue creates an issue in the fixture's project as the fixture's user.
func (f *fixture) createIssue(title string, in issue.CreateInput) *issue.IssueDetail {
	f.t.Helper()
	in.Title = title
	d, err := f.issues.CreateIssue(f.ctx, f.projectID, f.userID, in)
	require.NoError(f.t, err)
	return d
}
