package issue

import (
	"regexp"
	"strconv"
	"strings"
)

// issueKeyPattern matches issue keys such as ENG-123. A project key starts with a
// letter and contains only uppercase letters and digits.
var issueKeyPattern = regexp.MustCompile(`^([A-Z][A-Z0-9]*)-([0-9]{1,18})$`)

// FormatIssueKey builds the canonical issue key for a project key and number.
func FormatIssueKey(projectKey string, number int64) string {
	return NormalizeIssueKey(projectKey) + "-" + strconv.FormatInt(number, 10)
}

// ParseIssueKey splits an issue key into its project key and issue number. It is
// case-insensitive and rejects malformed references.
func ParseIssueKey(ref string) (projectKey string, number int64, ok bool) {
	m := issueKeyPattern.FindStringSubmatch(NormalizeIssueKey(ref))
	if m == nil {
		return "", 0, false
	}
	n, err := strconv.ParseInt(m[2], 10, 64)
	if err != nil || n <= 0 {
		return "", 0, false
	}
	return m[1], n, true
}

// LooksLikeIssueKey reports whether ref has the shape of an issue key.
func LooksLikeIssueKey(ref string) bool {
	_, _, ok := ParseIssueKey(ref)
	return ok
}

// NormalizeIssueKey trims and uppercases a key for storage or lookup.
func NormalizeIssueKey(ref string) string {
	return strings.ToUpper(strings.TrimSpace(ref))
}
