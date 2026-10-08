package team_test

import (
	"testing"

	"github.com/mohammadhprp/issues/internal/team"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestSlugifyKey(t *testing.T) {
	cases := map[string]string{
		"Engineering": "ENGINEERIN", // capped at 10 chars
		"Product":     "PRODUCT",
		"Design Team": "DESIGNTEAM",
		"platform-1":  "PLATFORM1",
		"  ops  ":     "OPS",
		"!!!":         "",
		"a":           "A",
		"":            "",
	}
	for in, want := range cases {
		assert.Equal(t, want, team.SlugifyKey(in), "input %q", in)
	}
}

func TestNormalizeTeamKey(t *testing.T) {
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
	}
	for _, c := range cases {
		got, err := team.NormalizeTeamKey(c.in)
		if c.ok {
			require.NoError(t, err, "input %q", c.in)
			assert.Equal(t, c.want, got, "input %q", c.in)
		} else {
			assert.Error(t, err, "input %q", c.in)
		}
	}
}

func TestSlugifyThenNormalize(t *testing.T) {
	// A derived key from a normal team name is itself a valid team key.
	derived := team.SlugifyKey("Design Team")
	require.Len(t, derived, len("DESIGNTEAM"))
	key, err := team.NormalizeTeamKey(derived)
	require.NoError(t, err)
	assert.Equal(t, "DESIGNTEAM", key)
}
