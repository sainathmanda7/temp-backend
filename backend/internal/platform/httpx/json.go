package httpx

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
)

const maxBodyBytes = 1 << 20 // 1 MB: no console request needs more; image uploads go straight to storage

// DecodeJSON reads a JSON request body into dst. It rejects bodies that are
// too large, not JSON, contain unknown fields (usually a client typo that would
// otherwise be silently ignored) or contain more than one value.
func DecodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	if mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type")); mt != "application/json" {
		return NewError(http.StatusUnsupportedMediaType, codeUnsupportedFormat, "Send the request as JSON.")
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			return NewError(http.StatusRequestEntityTooLarge, CodeValidationFailed, "That request is too large.")
		}
		return NewError(http.StatusBadRequest, CodeValidationFailed, "We couldn’t read that request: "+err.Error())
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return NewError(http.StatusBadRequest, CodeValidationFailed, "Send one JSON value only.")
	}
	return nil
}
