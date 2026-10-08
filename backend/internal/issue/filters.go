package issue

import (
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/cursor"
	"github.com/mohammadhprp/issues/internal/platform/ids"
)

// Valid enum sets shared by filters, validation and bulk operations.
var (
	validPriorities = map[string]bool{
		"urgent": true, "high": true, "medium": true, "low": true, "none": true,
	}
	validTypes = map[string]bool{
		"epic": true, "story": true, "task": true, "bug": true, "subtask": true,
		"spike": true, "incident": true, "improvement": true,
	}
	validRelations = map[string]bool{
		"blocks": true, "blocked_by": true, "relates_to": true,
		"duplicates": true, "duplicated_by": true, "parent": true, "child": true,
	}
)

// InverseRelation returns the reciprocal relation, used to maintain both sides of
// a typed issue link.
func InverseRelation(relation string) string {
	switch relation {
	case "blocks":
		return "blocked_by"
	case "blocked_by":
		return "blocks"
	case "duplicates":
		return "duplicated_by"
	case "duplicated_by":
		return "duplicates"
	case "parent":
		return "child"
	case "child":
		return "parent"
	default: // relates_to is its own inverse
		return "relates_to"
	}
}

// SortSpec describes a whitelisted, injection-safe ordering.
type SortSpec struct {
	Column     string
	Dir        string // "asc" | "desc"
	CursorSafe bool
}

var sortColumns = map[string]bool{
	"updated_at": true, "created_at": true, "number": true, "position": true,
	"due_date": true, "priority": true, "key": true, "title": true,
}

// Nullable / non-keyset columns are excluded from cursor pagination.
var cursorSafeColumns = map[string]bool{
	"updated_at": true, "created_at": true, "number": true,
	"position": true, "key": true, "title": true,
}

// ParseSort parses a sort expression such as "-updated_at" (descending) or
// "position" (ascending). The default is newest-updated first.
func ParseSort(raw string) (SortSpec, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		raw = "-updated_at"
	}
	dir := "asc"
	if strings.HasPrefix(raw, "-") {
		dir = "desc"
		raw = raw[1:]
	}
	if !sortColumns[raw] {
		return SortSpec{}, apperr.Invalid("invalid_sort", "Unknown sort field '"+raw+"'")
	}
	return SortSpec{Column: raw, Dir: dir, CursorSafe: cursorSafeColumns[raw]}, nil
}

// Filters is the parsed, validated issue list query.
type Filters struct {
	StatusID       string
	StatusCategory string
	Priority       []string
	Assignee       string
	Reporter       string
	Type           []string
	Sprint         string
	Epic           string
	Label          string
	Due            string // "", "overdue", "this_week", "range"
	DueFrom        *time.Time
	DueTo          *time.Time
	CreatedFrom    *time.Time
	CreatedTo      *time.Time
	UpdatedFrom    *time.Time
	UpdatedTo      *time.Time
	Q              string
	Sort           SortSpec
	Limit          int
	Cursor         string
}

// ParseFilters validates and normalizes the issue list query parameters.
func ParseFilters(v url.Values) (Filters, error) {
	f := Filters{Limit: 50}

	// status accepts a status UUID or a status category name.
	if raw := strings.TrimSpace(v.Get("status")); raw != "" {
		if ids.Valid(raw) {
			f.StatusID = raw
		} else {
			f.StatusCategory = raw
		}
	}

	var err error
	if f.Priority, err = parseEnumList(v.Get("priority"), validPriorities, "priority"); err != nil {
		return f, err
	}
	if f.Type, err = parseEnumList(v.Get("type"), validTypes, "type"); err != nil {
		return f, err
	}

	f.Assignee = strings.TrimSpace(v.Get("assignee"))
	f.Reporter = strings.TrimSpace(v.Get("reporter"))
	f.Sprint = strings.TrimSpace(v.Get("sprint"))
	f.Epic = strings.TrimSpace(v.Get("epic"))
	f.Label = strings.TrimSpace(v.Get("label"))
	f.Q = strings.TrimSpace(v.Get("q"))

	switch due := strings.ToLower(strings.TrimSpace(v.Get("due"))); due {
	case "", "any":
	case "overdue", "this_week":
		f.Due = due
	default:
		return f, apperr.Invalid("invalid_due", "due must be overdue or this_week")
	}

	if f.DueFrom, err = ParseDate(v.Get("due_from")); err != nil {
		return f, err
	}
	if f.DueTo, err = ParseDate(v.Get("due_to")); err != nil {
		return f, err
	}
	if f.DueFrom != nil || f.DueTo != nil {
		f.Due = "range"
	}
	if f.CreatedFrom, err = ParseDate(v.Get("created_from")); err != nil {
		return f, err
	}
	if f.CreatedTo, err = ParseDate(v.Get("created_to")); err != nil {
		return f, err
	}
	if f.UpdatedFrom, err = ParseDate(v.Get("updated_from")); err != nil {
		return f, err
	}
	if f.UpdatedTo, err = ParseDate(v.Get("updated_to")); err != nil {
		return f, err
	}

	if f.Sort, err = ParseSort(v.Get("sort")); err != nil {
		return f, err
	}

	if raw := strings.TrimSpace(v.Get("limit")); raw != "" {
		n, convErr := strconv.Atoi(raw)
		if convErr != nil || n <= 0 {
			return f, apperr.Invalid("invalid_limit", "limit must be a positive integer")
		}
		if n > 200 {
			n = 200
		}
		f.Limit = n
	}

	f.Cursor = strings.TrimSpace(v.Get("cursor"))
	return f, nil
}

func parseEnumList(raw string, allowed map[string]bool, field string) ([]string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.ToLower(strings.TrimSpace(p))
		if p == "" {
			continue
		}
		if !allowed[p] {
			return nil, apperr.Invalid("invalid_"+field, "Invalid "+field+" value '"+p+"'")
		}
		out = append(out, p)
	}
	return out, nil
}

// ParseDate parses an RFC3339 timestamp or a YYYY-MM-DD date. Empty input yields
// (nil, nil).
func ParseDate(raw string) (*time.Time, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	if t, err := time.Parse(time.RFC3339, raw); err == nil {
		u := t.UTC()
		return &u, nil
	}
	if t, err := time.Parse("2006-01-02", raw); err == nil {
		u := t.UTC()
		return &u, nil
	}
	return nil, apperr.Invalid("invalid_date", "Invalid date '"+raw+"'")
}

func startOfDay(t time.Time) time.Time {
	y, m, d := t.UTC().Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// EncodeCursor serializes a keyset cursor for the given sort.
func EncodeCursor(spec SortSpec, value, id string) string {
	return cursor.Encode(spec.Column, spec.Dir, value, id)
}

// DecodeCursor decodes a cursor and verifies it matches the active sort.
func DecodeCursor(raw string, spec SortSpec) (value, id string, err error) {
	parts, err := cursor.Decode(raw)
	if err != nil || len(parts) != 4 {
		return "", "", apperr.Invalid("invalid_cursor", "Invalid pagination cursor")
	}
	if parts[0] != spec.Column || parts[1] != spec.Dir {
		return "", "", apperr.Invalid("invalid_cursor", "Cursor does not match the requested sort")
	}
	return parts[2], parts[3], nil
}

// SortValue renders an issue's value for the active sort column into a cursor.
func SortValue(i *model.Issue, spec SortSpec) string {
	switch spec.Column {
	case "updated_at":
		return i.UpdatedAt.UTC().Format(time.RFC3339Nano)
	case "created_at":
		return i.CreatedAt.UTC().Format(time.RFC3339Nano)
	case "number":
		return strconv.FormatInt(i.Number, 10)
	case "position":
		return strconv.FormatFloat(i.Position, 'f', -1, 64)
	case "due_date":
		if i.DueDate == nil {
			return ""
		}
		return i.DueDate.UTC().Format(time.RFC3339Nano)
	case "priority":
		return i.Priority
	case "key":
		return i.Key
	case "title":
		return i.Title
	default:
		return i.ID
	}
}

var htmlTagPattern = regexp.MustCompile(`<[^>]*>`)

// StripHTML produces plain text from stored HTML for full-text search. Rendering
// and sanitization remain the frontend's concern; the backend only needs a
// searchable projection.
func StripHTML(s string) string {
	if s == "" {
		return ""
	}
	s = htmlTagPattern.ReplaceAllString(s, " ")
	s = strings.NewReplacer(
		"&nbsp;", " ",
		"&amp;", "&",
		"&lt;", "<",
		"&gt;", ">",
		"&quot;", "\"",
		"&#39;", "'",
		"&#x27;", "'",
	).Replace(s)
	return strings.Join(strings.Fields(s), " ")
}
