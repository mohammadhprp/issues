package config_test

import (
	"testing"

	"github.com/mohammadhprp/issues/internal/config"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Flow: SUPER_ADMIN_EMAILS is trimmed, lowercased and matched case-insensitively.
func TestSuperAdminEmailsParsedAndMatched(t *testing.T) {
	t.Setenv("SUPER_ADMIN_EMAILS", " Boss@Example.com , second@example.com ,,")

	c, err := config.Load()
	require.NoError(t, err)
	assert.Equal(t, []string{"boss@example.com", "second@example.com"}, c.SuperAdminEmails)
	assert.True(t, c.IsSuperAdminEmail("BOSS@example.com"))
	assert.True(t, c.IsSuperAdminEmail(" second@example.com "))
	assert.False(t, c.IsSuperAdminEmail("nobody@example.com"))
	assert.False(t, c.IsSuperAdminEmail(""))
}

// Flow: the registration and workspace-creation flags default to true and honour
// explicit false-like values.
func TestAllowFlagsDefaultsAndOverrides(t *testing.T) {
	t.Setenv("ALLOW_REGISTRATION", "")
	t.Setenv("ALLOW_WORKSPACE_CREATION", "")
	c, err := config.Load()
	require.NoError(t, err)
	assert.True(t, c.AllowRegistration)
	assert.True(t, c.AllowWorkspaceCreation)

	t.Setenv("ALLOW_REGISTRATION", "false")
	t.Setenv("ALLOW_WORKSPACE_CREATION", "off")
	c, err = config.Load()
	require.NoError(t, err)
	assert.False(t, c.AllowRegistration)
	assert.False(t, c.AllowWorkspaceCreation)

	t.Setenv("ALLOW_REGISTRATION", "yes")
	t.Setenv("ALLOW_WORKSPACE_CREATION", "1")
	c, err = config.Load()
	require.NoError(t, err)
	assert.True(t, c.AllowRegistration)
	assert.True(t, c.AllowWorkspaceCreation)
}
