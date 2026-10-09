package integrationdb_test

import (
	"strings"
	"testing"
	"time"

	"github.com/mohammadhprp/issues/internal/admin"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"github.com/mohammadhprp/issues/internal/settings"
	"github.com/mohammadhprp/issues/internal/workspace"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// adminTestConfig is a permissive config used by the admin tests.
func adminTestConfig() *config.Config {
	return &config.Config{
		AppURL:                 "http://localhost:3000",
		JWTSecret:              "itest-admin-secret",
		JWTTTL:                 time.Hour,
		AllowRegistration:      true,
		AllowWorkspaceCreation: true,
	}
}

// adminStack bundles the services the admin tests exercise.
type adminStack struct {
	settings *settings.Service
	auth     *auth.Service
	admin    *admin.Service
}

func newAdminStack(f *fixture, cfg *config.Config) *adminStack {
	st := settings.New(f.db.G, cfg)
	return &adminStack{
		settings: st,
		auth:     auth.NewService(auth.NewRepository(f.db.G), cfg, outbox.NewEnqueuer(), st),
		admin:    admin.NewService(admin.NewRepository(f.db.G), st, f.workspaces),
	}
}

// newGatedWorkspaceService builds a workspace service wired to the given settings.
func newGatedWorkspaceService(f *fixture, cfg *config.Config, st *settings.Service) *workspace.Service {
	return workspace.NewService(workspace.NewRepository(f.db.G), f.db.G, cfg, outbox.NewEnqueuer(), st, f.objects)
}

func resetPlatformSettings(f *fixture) {
	f.db.G.Exec(`DELETE FROM platform_settings`)
}

func uniqueEmail(prefix string) string {
	return "itest-admin-" + prefix + "-" + strings.ToLower(crypto.RandomHex(4)) + "@example.test"
}

func createAdminTestUser(t *testing.T, f *fixture, email string, super bool) *model.User {
	t.Helper()
	hash, err := crypto.HashPassword("password123")
	require.NoError(t, err)
	u := &model.User{
		ID: ids.New(), Email: email, Name: "User " + email,
		PasswordHash: hash, Timezone: "UTC", IsActive: true, IsSuperAdmin: super,
	}
	require.NoError(t, f.db.G.Create(u).Error)
	t.Cleanup(func() { f.db.G.Exec(`DELETE FROM users WHERE id = ?`, u.ID) })
	return u
}

// Flow: environment values are defaults; a stored row wins once an admin saves it.
func TestAdminSettingsEnvDefaultsAndOverride(t *testing.T) {
	f := newFixture(t)
	resetPlatformSettings(f)
	t.Cleanup(func() { resetPlatformSettings(f) })

	cfg := adminTestConfig()
	cfg.AllowRegistration = false
	cfg.AllowWorkspaceCreation = false
	st := settings.New(f.db.G, cfg)

	got, err := st.Get(f.ctx)
	require.NoError(t, err)
	assert.False(t, got.RegistrationEnabled)
	assert.False(t, got.WorkspaceCreationEnabled)

	yes := true
	_, err = st.Update(f.ctx, f.userID, settings.Patch{RegistrationEnabled: &yes})
	require.NoError(t, err)

	// A fresh service with permissive env defaults still observes the stored value.
	other, err := settings.New(f.db.G, adminTestConfig()).Get(f.ctx)
	require.NoError(t, err)
	assert.True(t, other.RegistrationEnabled, "stored value overrides env default")
	assert.True(t, other.WorkspaceCreationEnabled, "untouched key falls back to env default")
}

// Flow: registration is refused with `registration_disabled` while the switch is off,
// and works again once a super admin turns it back on.
func TestRegisterDisabledBlocksSignup(t *testing.T) {
	f := newFixture(t)
	resetPlatformSettings(f)
	t.Cleanup(func() { resetPlatformSettings(f) })

	stack := newAdminStack(f, adminTestConfig())
	no := false
	_, err := stack.settings.Update(f.ctx, f.userID, settings.Patch{RegistrationEnabled: &no})
	require.NoError(t, err)

	email := uniqueEmail("reg")
	_, _, err = stack.auth.Register(f.ctx, email, "Blocked", "password123")
	require.Error(t, err)
	var appErr *apperr.Error
	if assert.ErrorAs(t, err, &appErr) {
		assert.Equal(t, "registration_disabled", appErr.Code)
	}

	yes := true
	_, err = stack.settings.Update(f.ctx, f.userID, settings.Patch{RegistrationEnabled: &yes})
	require.NoError(t, err)

	u, sess, err := stack.auth.Register(f.ctx, email, "Allowed", "password123")
	require.NoError(t, err)
	assert.NotEmpty(t, sess.Token)
	t.Cleanup(func() { f.db.G.Exec(`DELETE FROM users WHERE id = ?`, u.ID) })
}

// Flow: an email listed in SUPER_ADMIN_EMAILS is granted super-admin access at signup.
func TestRegisterGrantsSuperAdminForListedEmail(t *testing.T) {
	f := newFixture(t)
	resetPlatformSettings(f)
	t.Cleanup(func() { resetPlatformSettings(f) })

	email := uniqueEmail("boss")
	cfg := adminTestConfig()
	cfg.SuperAdminEmails = []string{strings.ToLower(email)}
	stack := newAdminStack(f, cfg)

	u, _, err := stack.auth.Register(f.ctx, email, "Boss", "password123")
	require.NoError(t, err)
	assert.True(t, u.IsSuperAdmin)
	t.Cleanup(func() { f.db.G.Exec(`DELETE FROM users WHERE id = ?`, u.ID) })
}

// Flow: workspace creation is blocked for normal users when disabled, but a super
// admin may always create one.
func TestWorkspaceCreationGate(t *testing.T) {
	f := newFixture(t)
	resetPlatformSettings(f)
	t.Cleanup(func() { resetPlatformSettings(f) })

	cfg := adminTestConfig()
	stack := newAdminStack(f, cfg)
	wsSvc := newGatedWorkspaceService(f, cfg, stack.settings)

	no := false
	_, err := stack.settings.Update(f.ctx, f.userID, settings.Patch{WorkspaceCreationEnabled: &no})
	require.NoError(t, err)

	normal := createAdminTestUser(t, f, uniqueEmail("normal"), false)
	_, err = wsSvc.Create(f.ctx, normal.ID, "Blocked WS", "", "itest-blocked-"+ids.New()[:8])
	require.Error(t, err)
	var appErr *apperr.Error
	if assert.ErrorAs(t, err, &appErr) {
		assert.Equal(t, "workspace_creation_disabled", appErr.Code)
	}

	boss := createAdminTestUser(t, f, uniqueEmail("boss"), true)
	ws, err := wsSvc.Create(f.ctx, boss.ID, "Allowed WS", "", "itest-allowed-"+ids.New()[:8])
	require.NoError(t, err)
	t.Cleanup(func() { f.db.G.Exec(`DELETE FROM workspaces WHERE id = ?`, ws.ID) })
}

// Flow: an admin cannot deactivate or demote themselves, and cannot remove the last
// active super admin.
func TestAdminUserGuards(t *testing.T) {
	f := newFixture(t)
	stack := newAdminStack(f, adminTestConfig())

	no := false
	_, err := stack.admin.UpdateUser(f.ctx, f.userID, f.userID, admin.UserPatch{IsActive: &no})
	require.Error(t, err)
	var appErr *apperr.Error
	if assert.ErrorAs(t, err, &appErr) {
		assert.Equal(t, "cannot_modify_self", appErr.Code)
	}

	boss := createAdminTestUser(t, f, uniqueEmail("boss"), true)
	restore := deactivateOtherSuperAdmins(t, f, boss.ID)
	t.Cleanup(restore)

	_, err = stack.admin.UpdateUser(f.ctx, f.userID, boss.ID, admin.UserPatch{IsSuperAdmin: &no})
	require.Error(t, err)
	if assert.ErrorAs(t, err, &appErr) {
		assert.Equal(t, "last_super_admin", appErr.Code)
	}

	_, err = stack.admin.UpdateUser(f.ctx, boss.ID, boss.ID, admin.UserPatch{IsSuperAdmin: &no})
	require.Error(t, err)
	if assert.ErrorAs(t, err, &appErr) {
		assert.Equal(t, "cannot_modify_self", appErr.Code)
	}
}

// deactivateOtherSuperAdmins temporarily deactivates every active super admin except
// keepID so the "last super admin" guard is deterministic. It returns a restore func.
func deactivateOtherSuperAdmins(t *testing.T, f *fixture, keepID string) func() {
	t.Helper()
	var idsToRestore []string
	require.NoError(t, f.db.G.Model(&model.User{}).
		Where("is_super_admin AND is_active AND id <> ?", keepID).
		Pluck("id", &idsToRestore).Error)
	if len(idsToRestore) > 0 {
		require.NoError(t, f.db.G.Model(&model.User{}).
			Where("id IN ?", idsToRestore).Update("is_active", false).Error)
	}
	return func() {
		if len(idsToRestore) > 0 {
			f.db.G.Model(&model.User{}).Where("id IN ?", idsToRestore).Update("is_active", true)
		}
	}
}

// Flow: deactivating an account ends its sessions and its tokens stop resolving.
func TestDeactivateRevokesSessions(t *testing.T) {
	f := newFixture(t)
	resetPlatformSettings(f)
	t.Cleanup(func() { resetPlatformSettings(f) })

	stack := newAdminStack(f, adminTestConfig())
	actor := createAdminTestUser(t, f, uniqueEmail("actor"), true)

	target, sess, err := stack.auth.Register(f.ctx, uniqueEmail("victim"), "Victim", "password123")
	require.NoError(t, err)
	t.Cleanup(func() { f.db.G.Exec(`DELETE FROM users WHERE id = ?`, target.ID) })

	var n int64
	require.NoError(t, f.db.G.Model(&model.Session{}).Where("user_id = ?", target.ID).Count(&n).Error)
	require.EqualValues(t, 1, n)

	no := false
	_, err = stack.admin.UpdateUser(f.ctx, actor.ID, target.ID, admin.UserPatch{IsActive: &no})
	require.NoError(t, err)

	require.NoError(t, f.db.G.Model(&model.Session{}).Where("user_id = ?", target.ID).Count(&n).Error)
	assert.Zero(t, n, "sessions revoked on deactivation")

	_, err = stack.auth.UserForToken(f.ctx, sess.Token)
	assert.Error(t, err, "revoked token no longer resolves")
}

// Flow: deleting a workspace through the admin API removes it and its dependents.
func TestAdminDeleteWorkspaceRemovesEverything(t *testing.T) {
	f := newFixture(t)
	stack := newAdminStack(f, adminTestConfig())

	require.NoError(t, stack.admin.DeleteWorkspace(f.ctx, f.workspaceID))

	var n int64
	require.NoError(t, f.db.G.Model(&model.Workspace{}).Where("id = ?", f.workspaceID).Count(&n).Error)
	assert.Zero(t, n, "workspace is gone")
	require.NoError(t, f.db.G.Model(&model.WorkspaceMember{}).Where("workspace_id = ?", f.workspaceID).Count(&n).Error)
	assert.Zero(t, n, "memberships cascade")
	require.NoError(t, f.db.G.Model(&model.Project{}).Where("workspace_id = ?", f.workspaceID).Count(&n).Error)
	assert.Zero(t, n, "projects cascade")
}

// Flow: removing the only owner is refused with `last_owner`.
func TestAdminRemoveMemberGuardsLastOwner(t *testing.T) {
	f := newFixture(t)
	stack := newAdminStack(f, adminTestConfig())

	err := stack.admin.RemoveMember(f.ctx, f.workspaceID, f.userID)
	require.Error(t, err)
	var appErr *apperr.Error
	if assert.ErrorAs(t, err, &appErr) {
		assert.Equal(t, "last_owner", appErr.Code)
	}
}

// Flow: admin list endpoints return the fixture's rows.
func TestAdminListsAndStats(t *testing.T) {
	f := newFixture(t)
	stack := newAdminStack(f, adminTestConfig())

	stats, err := stack.admin.Stats(f.ctx)
	require.NoError(t, err)
	assert.GreaterOrEqual(t, stats.Users, int64(1))
	assert.GreaterOrEqual(t, stats.Workspaces, int64(1))

	users, _, err := stack.admin.ListUsers(f.ctx, "", 10, "")
	require.NoError(t, err)
	assert.NotEmpty(t, users)

	workspaces, _, err := stack.admin.ListWorkspaces(f.ctx, "", 10, "")
	require.NoError(t, err)
	assert.NotEmpty(t, workspaces)
}
