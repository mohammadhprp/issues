package integrationdb_test

import (
	"context"
	"fmt"
	"regexp"
	"sync"
	"testing"
	"time"

	"github.com/mohammadhprp/issues/internal/issue"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"github.com/mohammadhprp/issues/internal/project"
	"github.com/mohammadhprp/issues/internal/rbac"
	"github.com/mohammadhprp/issues/internal/wiki"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Flow 1: creating a project provisions the default workflow and the creator's
// membership.
func TestProjectCreationDefaults(t *testing.T) {
	f := newFixture(t)

	statuses, err := f.projects.ListStatuses(f.ctx, f.projectID)
	require.NoError(t, err)
	require.Len(t, statuses, len(project.DefaultStatuses()))

	var defaults, terminals int
	for _, s := range statuses {
		if s.IsDefault {
			defaults++
		}
		if s.IsTerminal {
			terminals++
		}
	}
	assert.Equal(t, 1, defaults, "exactly one default status")
	assert.Equal(t, 1, terminals, "exactly one terminal status")

	// The creator is a project admin member.
	members, err := f.projects.ListMembers(f.ctx, f.projectID)
	require.NoError(t, err)
	var creator *project.ProjectMemberDTO
	for i := range members {
		if members[i].UserID == f.userID {
			creator = &members[i]
		}
	}
	require.NotNil(t, creator, "creator should be a project member")
	assert.Equal(t, rbac.ProjectAdmin, creator.Role)
}

// Flow 2: issue keys follow <KEY>-<n> and numbering increments per project.
func TestIssueKeyFormatAndNumbering(t *testing.T) {
	f := newFixture(t)

	first := f.createIssue("First issue", issue.CreateInput{})
	second := f.createIssue("Second issue", issue.CreateInput{})

	assert.Equal(t, f.projectKey+"-1", first.Key)
	assert.Equal(t, int64(1), first.Number)
	assert.Equal(t, f.projectKey+"-2", second.Key)
	assert.Equal(t, int64(2), second.Number)

	keyRe := regexp.MustCompile(`^` + regexp.QuoteMeta(f.projectKey) + `-\d+$`)
	assert.Regexp(t, keyRe, first.Key)
	assert.Regexp(t, keyRe, second.Key)
}

// Flow 2 (atomicity): concurrent creates must never reuse a number.
func TestIssueNumberingIsAtomic(t *testing.T) {
	f := newFixture(t)

	const n = 8
	numbers := make([]int64, n)
	errs := make([]error, n)

	var wg sync.WaitGroup
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			d, err := f.issues.CreateIssue(context.Background(), f.projectID, f.userID,
				issue.CreateInput{Title: fmt.Sprintf("concurrent issue %d", i)})
			if err != nil {
				errs[i] = err
				return
			}
			numbers[i] = d.Number
		}(i)
	}
	wg.Wait()

	for i, err := range errs {
		require.NoErrorf(t, err, "create %d", i)
	}
	seen := map[int64]bool{}
	for _, num := range numbers {
		assert.Falsef(t, seen[num], "duplicate issue number %d", num)
		seen[num] = true
		assert.GreaterOrEqual(t, num, int64(1))
		assert.LessOrEqual(t, num, int64(n))
	}
	assert.Len(t, seen, n)
}

// Flow 3: moving between statuses maintains completed_at.
func TestIssueStatusTransitionsMaintainCompletedAt(t *testing.T) {
	f := newFixture(t)
	inProgress := f.statusByCategory("in_progress")
	done := f.statusByCategory("done")

	d := f.createIssue("Move me", issue.CreateInput{})
	assert.Nil(t, d.CompletedAt)

	sum, err := f.issues.SetStatus(f.ctx, d.ID, f.userID, inProgress.ID)
	require.NoError(t, err)
	assert.Equal(t, inProgress.ID, sum.Status.ID)
	assert.Nil(t, sum.CompletedAt, "non-terminal status clears completed_at")

	sum, err = f.issues.SetStatus(f.ctx, d.ID, f.userID, done.ID)
	require.NoError(t, err)
	assert.Equal(t, done.ID, sum.Status.ID)
	require.NotNil(t, sum.CompletedAt, "terminal status stamps completed_at")
	stamped := *sum.CompletedAt

	sum, err = f.issues.SetStatus(f.ctx, d.ID, f.userID, inProgress.ID)
	require.NoError(t, err)
	assert.Nil(t, sum.CompletedAt, "leaving terminal clears completed_at")

	// Re-entering terminal stamps a fresh timestamp.
	sum, err = f.issues.SetStatus(f.ctx, d.ID, f.userID, done.ID)
	require.NoError(t, err)
	require.NotNil(t, sum.CompletedAt)
	assert.False(t, sum.CompletedAt.Before(stamped))
}

// Flow 4: sprint planning, the single-active-sprint rule, and completing a sprint
// returns only unfinished work to the backlog.
func TestSprintLifecycleMovesUnfinishedToBacklog(t *testing.T) {
	f := newFixture(t)
	done := f.statusByCategory("done")

	unfinished := f.createIssue("Unfinished work", issue.CreateInput{})
	finished := f.createIssue("Finished work", issue.CreateInput{})

	start := time.Now().UTC().AddDate(0, 0, -1)
	end := time.Now().UTC().AddDate(0, 0, 6)

	s1, err := f.sprints.Create(f.ctx, f.userID, f.projectID, "Sprint 1", "ship it", &start, &end)
	require.NoError(t, err)
	s2, err := f.sprints.Create(f.ctx, f.userID, f.projectID, "Sprint 2", "", &start, &end)
	require.NoError(t, err)

	added, err := f.sprints.AddIssues(f.ctx, f.userID, s1.ID, []string{unfinished.ID, finished.ID})
	require.NoError(t, err)
	assert.Equal(t, 2, added.IssueCount)

	// Complete one issue so it stays behind when the sprint closes.
	_, err = f.issues.SetStatus(f.ctx, finished.ID, f.userID, done.ID)
	require.NoError(t, err)

	started, err := f.sprints.Start(f.ctx, f.userID, s1.ID, start, end)
	require.NoError(t, err)
	assert.Equal(t, "active", started.Status)

	// A second active sprint is rejected.
	_, err = f.sprints.Start(f.ctx, f.userID, s2.ID, start, end)
	require.Error(t, err)
	if ae, ok := apperr.As(err); ok {
		assert.Equal(t, "sprint_active", ae.Code)
	}
	var activeCount int64
	require.NoError(t, f.db.G.Raw(
		`SELECT COUNT(*) FROM sprints WHERE project_id = ? AND status = 'active'`, f.projectID).
		Scan(&activeCount).Error)
	assert.Equal(t, int64(1), activeCount, "exactly one active sprint")

	result, err := f.sprints.Complete(f.ctx, f.userID, s1.ID, "backlog")
	require.NoError(t, err)
	assert.Equal(t, "completed", result.Sprint.Status)
	assert.Equal(t, "backlog", result.MovedTo)
	assert.Equal(t, int64(1), result.MovedIssues, "only the unfinished issue moves")

	moved, err := f.issues.Resolve(f.ctx, unfinished.ID)
	require.NoError(t, err)
	assert.Nil(t, moved.SprintID, "unfinished issue is back in the backlog")
	assert.True(t, moved.InBacklog)

	kept, err := f.issues.Resolve(f.ctx, finished.ID)
	require.NoError(t, err)
	require.NotNil(t, kept.SprintID, "completed issue stays in the completed sprint")
	assert.Equal(t, s1.ID, *kept.SprintID)
}

// Flow 5: patching a wiki page body refreshes body_text and full-text search.
func TestWikiPagePatchUpdatesBodyTextAndSearch(t *testing.T) {
	f := newFixture(t)
	pid := f.projectID

	page, err := f.wikis.Create(f.ctx, f.userID, f.workspaceID, &pid, wiki.CreateInput{
		Title: "Design Doc", Icon: "doc", Body: "<p>initial</p>",
	})
	require.NoError(t, err)

	body := "<p>Hello <b>searchable</b> unicorn</p>"
	patched, err := f.wikis.Patch(f.ctx, page.ID, wiki.PatchInput{Body: &body}, wiki.Viewer{UserID: f.userID})
	require.NoError(t, err)
	require.NotNil(t, patched.Body)
	assert.Equal(t, body, *patched.Body)

	var bodyText string
	require.NoError(t, f.db.G.Raw(`SELECT body_text FROM wiki_pages WHERE id = ?`, page.ID).
		Row().Scan(&bodyText))
	assert.Equal(t, "Hello searchable unicorn", bodyText)

	hits, err := f.wikis.Search(f.ctx, "unicorn", f.workspaceID, &pid, 20)
	require.NoError(t, err)
	var found bool
	for _, h := range hits {
		if h.ID == page.ID {
			found = true
		}
	}
	assert.True(t, found, "patched page should be searchable by new body text")
}

// Flow 6: file metadata can be linked to an issue without S3.
func TestIssueAttachmentFileMetadata(t *testing.T) {
	f := newFixture(t)
	d := f.createIssue("Has an attachment", issue.CreateInput{})

	file := &model.File{
		WorkspaceID:      f.workspaceID,
		ProjectID:        &f.projectID,
		ObjectKey:        "itest/" + ids.New() + "/report.pdf",
		OriginalFilename: "report.pdf",
		MimeType:         "application/pdf",
		SizeBytes:        2048,
		UploaderID:       &f.userID,
		Uploaded:         true,
	}
	require.NoError(t, f.db.G.Create(file).Error)

	att, err := f.issues.AddAttachment(f.ctx, d.ID, f.userID, file.ID)
	require.NoError(t, err)
	assert.Equal(t, "report.pdf", att.Filename)
	assert.Equal(t, "application/pdf", att.MimeType)
	assert.Equal(t, int64(2048), att.SizeBytes)
	assert.Contains(t, att.URL, file.ID)

	detail, err := f.issues.GetIssue(f.ctx, d.ID)
	require.NoError(t, err)
	require.Len(t, detail.Attachments, 1)
	assert.Equal(t, "report.pdf", detail.Attachments[0].Filename)
}
