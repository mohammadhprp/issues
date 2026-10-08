// Package apperr defines typed domain errors that map cleanly onto HTTP status codes.
package apperr

import (
	"errors"
	"fmt"
	"net/http"
)

// Error is a typed application error carrying a stable machine code and HTTP status.
type Error struct {
	Code    string
	Message string
	Status  int
	Err     error
}

func (e *Error) Error() string {
	if e.Err != nil {
		return fmt.Sprintf("%s: %s: %v", e.Code, e.Message, e.Err)
	}
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

func (e *Error) Unwrap() error { return e.Err }

func New(code, message string, status int) *Error {
	return &Error{Code: code, Message: message, Status: status}
}

func Wrap(code, message string, status int, err error) *Error {
	return &Error{Code: code, Message: message, Status: status, Err: err}
}

// Common constructors.
func NotFound(code, message string) *Error  { return New(code, message, http.StatusNotFound) }
func Invalid(code, message string) *Error   { return New(code, message, http.StatusBadRequest) }
func Conflict(code, message string) *Error  { return New(code, message, http.StatusConflict) }
func Forbidden(code, message string) *Error { return New(code, message, http.StatusForbidden) }
func Unauthorized(message string) *Error {
	return New("unauthorized", message, http.StatusUnauthorized)
}
func Internal(err error) *Error {
	return Wrap("internal_error", "Something went wrong", http.StatusInternalServerError, err)
}

// As extracts an *Error from an error chain, if present.
func As(err error) (*Error, bool) {
	var e *Error
	if errors.As(err, &e) {
		return e, true
	}
	return nil, false
}
