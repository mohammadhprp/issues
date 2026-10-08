package integrationdb_test

import (
	"testing"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/notification"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// The inbox is per user, but a workspace-scoped list must only return that
// workspace's notifications.
func TestNotificationListScopedToWorkspace(t *testing.T) {
	f := newFixture(t)
	repo := notification.NewRepository(f.db.G)

	ws := f.workspaceID
	require.NoError(t, repo.Create(f.ctx, &model.Notification{
		ID: ids.New(), UserID: f.userID, WorkspaceID: &ws,
		Type: "issue_assigned", Title: "You were assigned ENG-1",
	}))

	inWorkspace, err := repo.List(f.ctx, f.userID, ws, false, 30, nil)
	require.NoError(t, err)
	assert.Len(t, inWorkspace, 1)

	otherWorkspace, err := repo.List(f.ctx, f.userID, ids.New(), false, 30, nil)
	require.NoError(t, err)
	assert.Empty(t, otherWorkspace, "notifications from one workspace must not leak into another")

	all, err := repo.List(f.ctx, f.userID, "", false, 30, nil)
	require.NoError(t, err)
	assert.Len(t, all, 1)
}
