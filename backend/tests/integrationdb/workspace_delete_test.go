package integrationdb_test

import (
	"context"
	"testing"

	"github.com/mohammadhprp/issues/internal/issue"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// recordingObjects stands in for the object store and records deleted keys.
type recordingObjects struct {
	keys []string
}

func (o *recordingObjects) DeleteObject(_ context.Context, key string) error {
	o.keys = append(o.keys, key)
	return nil
}

// Flow: deleting a workspace removes its projects, issues and file rows, and the
// stored objects behind those files.
func TestWorkspaceDeleteRemovesEverything(t *testing.T) {
	f := newFixture(t)
	f.createIssue("Doomed issue", issue.CreateInput{})

	key := "itest-" + ids.New() + "/doomed.txt"
	require.NoError(t, f.db.G.Exec(`
		INSERT INTO files (workspace_id, object_key, original_filename, mime_type, size_bytes)
		VALUES (?, ?, 'doomed.txt', 'text/plain', 3)`, f.workspaceID, key).Error)

	require.NoError(t, f.workspaces.Delete(f.ctx, f.workspaceID))

	var ws int64
	require.NoError(t, f.db.G.Model(&model.Workspace{}).Where("id = ?", f.workspaceID).Count(&ws).Error)
	assert.Zero(t, ws, "workspace row is gone")

	var projects, issues, files int64
	f.db.G.Model(&model.Project{}).Where("workspace_id = ?", f.workspaceID).Count(&projects)
	f.db.G.Model(&model.Issue{}).Where("workspace_id = ?", f.workspaceID).Count(&issues)
	f.db.G.Table("files").Where("workspace_id = ?", f.workspaceID).Count(&files)
	assert.Zero(t, projects, "projects cascade")
	assert.Zero(t, issues, "issues cascade")
	assert.Zero(t, files, "file rows cascade")

	assert.Equal(t, []string{key}, f.objects.keys, "stored objects are removed")
}

// Flow: deleting an unknown workspace reports not found instead of succeeding.
func TestWorkspaceDeleteUnknownIsNotFound(t *testing.T) {
	f := newFixture(t)
	err := f.workspaces.Delete(f.ctx, ids.New())
	require.Error(t, err)
	var appErr *apperr.Error
	if assert.ErrorAs(t, err, &appErr) {
		assert.Equal(t, "workspace_not_found", appErr.Code)
	}
}
