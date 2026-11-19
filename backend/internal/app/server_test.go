package app

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http/httptest"
	"strings"
	"testing"
)

type fakeDB struct{ err error }

func (f fakeDB) Ping(context.Context) error { return f.err }

func get(t *testing.T, db Pinger, path string) *httptest.ResponseRecorder {
	t.Helper()
	h := Handler(Deps{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), DB: db})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", path, nil))
	return rec
}

func TestHealth(t *testing.T) {
	if rec := get(t, fakeDB{}, "/healthz"); rec.Code != 200 {
		t.Errorf("healthz = %d", rec.Code)
	}
	if rec := get(t, fakeDB{}, "/readyz"); rec.Code != 200 {
		t.Errorf("readyz with a working database = %d", rec.Code)
	}
	// The process is alive but can't serve: restart is not the fix, routing traffic away is.
	down := fakeDB{err: errors.New("connection refused")}
	if rec := get(t, down, "/healthz"); rec.Code != 200 {
		t.Errorf("healthz must not depend on the database, got %d", rec.Code)
	}
	if rec := get(t, down, "/readyz"); rec.Code != 503 {
		t.Errorf("readyz with the database down = %d", rec.Code)
	}
}

func TestUnknownRoutesAnswerInTheStandardShape(t *testing.T) {
	for _, path := range []string{"/nope", "/api/v1/nope"} {
		rec := get(t, fakeDB{}, path)
		if rec.Code != 404 || !strings.Contains(rec.Body.String(), `"code":"not_found"`) {
			t.Errorf("%s: %d %s", path, rec.Code, rec.Body)
		}
		if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s: missing security headers", path)
		}
	}
}
