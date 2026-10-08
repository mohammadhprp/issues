// Package integration implements provider-neutral GitHub and GitLab integrations:
// workspace connections, repository linking, normalized external code items,
// webhook ingestion with signature verification, issue-key linking and status
// automation.
package integration

import (
	"regexp"
	"strings"
)

// issueKeyPattern matches issue keys such as ENG-123 anywhere in a string. The
// project prefix starts with a letter and contains up to 10 uppercase letters or
// digits. Matching is case-insensitive; callers normalize to uppercase.
var issueKeyPattern = regexp.MustCompile(`(?i)\b([A-Z][A-Z0-9]{0,9})-([0-9]{1,18})\b`)

// ExtractIssueKeys returns unique uppercase issue keys found across the inputs,
// preserving first-seen order.
func ExtractIssueKeys(texts ...string) []string {
	seen := map[string]bool{}
	var out []string
	for _, t := range texts {
		for _, m := range issueKeyPattern.FindAllStringSubmatch(t, -1) {
			key := strings.ToUpper(m[1]) + "-" + m[2]
			if !seen[key] {
				seen[key] = true
				out = append(out, key)
			}
		}
	}
	return out
}

// ExtractIssueKeysFromPR scans a pull/merge request title, body and source branch.
func ExtractIssueKeysFromPR(title, body, sourceBranch string) []string {
	return ExtractIssueKeys(title, body, sourceBranch)
}

// NormalizeIssueKey trims and uppercases an issue key.
func NormalizeIssueKey(s string) string { return strings.ToUpper(strings.TrimSpace(s)) }

// NormalizeCodeState maps provider-specific state plus draft/merged flags onto
// the normalized set: draft | open | merged | closed.
func NormalizeCodeState(rawState string, draft, merged bool) string {
	if merged {
		return "merged"
	}
	switch strings.ToLower(strings.TrimSpace(rawState)) {
	case "closed":
		return "closed"
	case "merged":
		return "merged"
	}
	if draft {
		return "draft"
	}
	return "open"
}

// NormalizeKind maps a provider to its normalized code-item kind.
func NormalizeKind(provider string) string {
	if strings.EqualFold(provider, "gitlab") {
		return "merge_request"
	}
	return "pull_request"
}

// DefaultStatusCategories maps a normalized external state to the project status
// category the integration should move the linked issue to. "closed" (unmerged)
// is intentionally absent: it leaves the issue untouched.
var DefaultStatusCategories = map[string]string{
	"draft":  "review",
	"open":   "review",
	"merged": "done",
}

// DefaultStatusCategory returns the default status category for an external state.
func DefaultStatusCategory(state string) (string, bool) {
	c, ok := DefaultStatusCategories[strings.ToLower(strings.TrimSpace(state))]
	return c, ok
}
