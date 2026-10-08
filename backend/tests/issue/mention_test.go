package issue_test

import (
	"testing"

	"github.com/mohammadhprp/issues/internal/issue"
	"github.com/stretchr/testify/assert"
)

func TestExtractMentions(t *testing.T) {
	const ada = "2e3ef828-08d8-4e66-ab3b-5a65b2ca9e69"
	const grace = "8f14e45f-ceea-467a-9c1e-1c2a3b4c5d6e"

	tests := []struct {
		name string
		in   string
		want []string
	}{
		{"empty", "", nil},
		{"plain text", "No mentions here.", nil},
		{"single", "Hey @[Ada Lovelace](user:" + ada + ") can you review?", []string{ada}},
		{"multiple preserve order", "@[Ada](user:" + ada + ") and @[Grace](user:" + grace + ")", []string{ada, grace}},
		{"duplicates collapse", "@[Ada](user:" + ada + ") @[Ada Lovelace](user:" + ada + ")", []string{ada}},
		{"residual mention is not extracted", "@[Ada](user:)", nil},
		{"plain at handle ignored", "cc @ada please", nil},
		{"bracketed non-mention ignored", "[Ada](user:" + ada + ")", nil},
		{"id with underscores and dashes", "@[Bot](user:bot_user-1)", []string{"bot_user-1"}},
		{"punct-heavy name", "@[Ada (PM)](user:" + ada + ")!", []string{ada}},
		{"across newlines only matches complete", "@[Ada](user:\n" + ada + ")", nil},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, issue.ExtractMentions(tc.in))
		})
	}
}
