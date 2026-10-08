// Package httpx holds HTTP helpers: JSON encoding, error responses, request IDs, decoding.
package httpx

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/log"
)

// ErrorBody is the canonical error envelope.
type ErrorBody struct {
	Error ErrorDetail `json:"error"`
}

type ErrorDetail struct {
	Code      string `json:"code"`
	Message   string `json:"message"`
	RequestID string `json:"request_id,omitempty"`
}

// JSON writes v as JSON with the given status.
func JSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if v == nil {
		return
	}
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.With("error", err).Error("failed to encode response")
	}
}

// NoContent writes a 204.
func NoContent(w http.ResponseWriter) { w.WriteHeader(http.StatusNoContent) }

// Error writes a typed error response, defaulting to 500 for unknown errors.
// Client cancellations are not server errors and are not logged as such.
func Error(w http.ResponseWriter, r *http.Request, err error) {
	reqID := RequestID(r.Context())
	if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		log.With("request_id", reqID, "path", r.URL.Path).Debug("request canceled by client")
		w.WriteHeader(499) // client closed request (nginx convention)
		return
	}
	e, ok := apperr.As(err)
	if !ok {
		e = apperr.Internal(err)
	}
	if e.Status >= 500 {
		log.With("error", err, "request_id", reqID, "path", r.URL.Path).Error("request failed")
	}
	JSON(w, e.Status, ErrorBody{Error: ErrorDetail{Code: e.Code, Message: e.Message, RequestID: reqID}})
}

// Decode reads and validates a JSON body into dst, rejecting unknown fields and
// guarding against oversized payloads.
func Decode(r *http.Request, dst any) error {
	ct := r.Header.Get("Content-Type")
	if ct != "" && !hasJSONContentType(ct) {
		return apperr.Invalid("invalid_content_type", "Expected application/json")
	}
	dec := json.NewDecoder(io.LimitReader(r.Body, 4<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		var syntaxErr *json.SyntaxError
		var typeErr *json.UnmarshalTypeError
		switch {
		case errors.As(err, &syntaxErr):
			return apperr.Invalid("invalid_json", "Malformed JSON body")
		case errors.As(err, &typeErr):
			return apperr.Invalid("invalid_body", "Field '"+typeErr.Field+"' has the wrong type")
		case errors.Is(err, io.EOF):
			return apperr.Invalid("empty_body", "Request body is required")
		default:
			return apperr.Invalid("invalid_body", "Invalid request body: "+err.Error())
		}
	}
	return nil
}

func hasJSONContentType(ct string) bool {
	for i := 0; i < len(ct); i++ {
		if ct[i] == ';' {
			ct = ct[:i]
			break
		}
	}
	return trimSpace(ct) == "application/json"
}

func trimSpace(s string) string {
	start, end := 0, len(s)
	for start < end && (s[start] == ' ' || s[start] == '\t') {
		start++
	}
	for end > start && (s[end-1] == ' ' || s[end-1] == '\t') {
		end--
	}
	return s[start:end]
}

// Query returns a query parameter or a default.
func Query(r *http.Request, key, def string) string {
	if v := r.URL.Query().Get(key); v != "" {
		return v
	}
	return def
}
