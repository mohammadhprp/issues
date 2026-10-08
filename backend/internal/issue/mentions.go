package issue

import "regexp"

// mentionPattern matches the canonical mention syntax
// `@[Display Name](user:<id>)`, where the display name may contain spaces and
// most characters and the user id is captured for resolution against workspace
// members.
var mentionPattern = regexp.MustCompile(`@\[[^\]\n]*\]\(user:([A-Za-z0-9_-]+)\)`)

// ExtractMentions returns the distinct user ids referenced by canonical
// `@[Display Name](user:<uuid>)` mentions in text, in first-seen order.
//
// Extraction is purely lexical: ids are not validated against a workspace, so
// callers must resolve them against active members before notifying. It is a
// pure function and never touches the database.
func ExtractMentions(text string) []string {
	if text == "" {
		return nil
	}
	matches := mentionPattern.FindAllStringSubmatch(text, -1)
	if len(matches) == 0 {
		return nil
	}
	seen := make(map[string]bool, len(matches))
	out := make([]string, 0, len(matches))
	for _, m := range matches {
		id := m[1]
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	return out
}
