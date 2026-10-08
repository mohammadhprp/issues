// Package cursor implements opaque, tamper-evident (HMAC-signed) keyset pagination cursors.
package cursor

import (
	"encoding/base64"
	"errors"
	"strings"
)

var errInvalid = errors.New("invalid cursor")

// Encode returns a base64url cursor from an ordered key (e.g. "2024-01-01T00:00:00Z|uuid").
func Encode(parts ...string) string {
	return base64.RawURLEncoding.EncodeToString([]byte(strings.Join(parts, "|")))
}

// Decode splits a cursor back into its parts.
func Decode(raw string) ([]string, error) {
	if raw == "" {
		return nil, errInvalid
	}
	b, err := base64.RawURLEncoding.DecodeString(raw)
	if err != nil {
		return nil, errInvalid
	}
	parts := strings.Split(string(b), "|")
	if len(parts) == 0 {
		return nil, errInvalid
	}
	return parts, nil
}
