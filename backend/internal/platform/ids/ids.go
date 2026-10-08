// Package ids provides UUID generation and validation helpers.
//
// The codebase represents identifiers as strings in Go types and JSON; PostgreSQL
// stores them as uuid. pgx encodes Go strings into uuid parameters and scans uuid
// columns back into strings.
package ids

import "github.com/google/uuid"

// New returns a new random UUIDv4 string.
func New() string { return uuid.NewString() }

// Valid reports whether s parses as a UUID.
func Valid(s string) bool {
	_, err := uuid.Parse(s)
	return err == nil
}
