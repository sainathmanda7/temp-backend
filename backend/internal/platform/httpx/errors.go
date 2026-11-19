// Package httpx is the HTTP plumbing shared by every module: one error
// format, one way to write JSON, request IDs, logging and panic recovery.
// It knows nothing about orders or products.
package httpx

import (
	"encoding/json"
	"errors"
	"net/http"
)

// Error codes. They match ApiErrorCode in packages/api-types; the console
// branches on these, never on the human message.
const (
	CodeUnauthorized      = "unauthorized"
	CodeForbidden         = "forbidden"
	CodeFeatureNotInPlan  = "feature_not_in_plan"
	CodeLimitReached      = "limit_reached"
	CodeTenantReadOnly    = "tenant_read_only"
	CodeTenantSuspended   = "tenant_suspended"
	CodeTenantChanged     = "tenant_changed"
	CodeMFARequired       = "mfa_required"
	CodeRateLimited       = "rate_limited"
	CodeNotFound          = "not_found"
	CodeValidationFailed  = "validation_failed"
	CodeInternal          = "internal"
	codeMethodNotAllowed  = "method_not_allowed"
	codeUnsupportedFormat = "unsupported_media_type"
)

// Error is an error the client is allowed to see. Anything else a handler
// returns is treated as a bug: logged in full, shown to the client as "internal".
type Error struct {
	Status  int
	Code    string
	Message string
	// Details are extra fields in the error body, e.g. {"feature": "ai.assistant"}.
	Details map[string]any
}

func (e *Error) Error() string { return e.Code + ": " + e.Message }

func NewError(status int, code, message string) *Error {
	return &Error{Status: status, Code: code, Message: message}
}

// With returns a copy with an extra detail field.
func (e *Error) With(key string, value any) *Error {
	c := *e
	c.Details = make(map[string]any, len(e.Details)+1)
	for k, v := range e.Details {
		c.Details[k] = v
	}
	c.Details[key] = value
	return &c
}

var (
	ErrNotFound     = NewError(http.StatusNotFound, CodeNotFound, "We couldn’t find that.")
	ErrUnauthorized = NewError(http.StatusUnauthorized, CodeUnauthorized, "Please sign in again.")
	ErrForbidden    = NewError(http.StatusForbidden, CodeForbidden, "Your role doesn’t allow this.")
)

// WriteJSON sends v as JSON. API responses hold private brand data, so they
// are never stored by browsers or shared caches.
func WriteJSON(w http.ResponseWriter, status int, v any) {
	h := w.Header()
	h.Set("Content-Type", "application/json; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// WriteError sends err in the standard shape: {"error": {"code", "message", ...details}}.
func WriteError(w http.ResponseWriter, r *http.Request, err error) {
	var e *Error
	if !errors.As(err, &e) {
		Logger(r.Context()).Error("request failed", "err", err)
		e = NewError(http.StatusInternalServerError, CodeInternal, "Something went wrong on our side. Please try again.")
	}
	body := make(map[string]any, len(e.Details)+2)
	for k, v := range e.Details {
		body[k] = v
	}
	body["code"] = e.Code
	body["message"] = e.Message
	WriteJSON(w, e.Status, map[string]any{"error": body})
}

// HandlerFunc is an http handler that returns an error instead of writing it.
// Handlers stay short ("return httpx.ErrNotFound") and every error is
// formatted and logged in exactly one place.
type HandlerFunc func(w http.ResponseWriter, r *http.Request) error

func Handle(fn HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := fn(w, r); err != nil {
			WriteError(w, r, err)
		}
	}
}

// NotFound and MethodNotAllowed answer unknown routes in the standard shape.
func NotFound(w http.ResponseWriter, r *http.Request) { WriteError(w, r, ErrNotFound) }

func MethodNotAllowed(w http.ResponseWriter, r *http.Request) {
	WriteError(w, r, NewError(http.StatusMethodNotAllowed, codeMethodNotAllowed, "That action isn’t supported here."))
}
