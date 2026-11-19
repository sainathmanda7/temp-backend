package httpx

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func serve(h http.Handler, req *http.Request) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func errorBody(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var body struct {
		Error map[string]any `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("not JSON: %q", rec.Body.String())
	}
	return body.Error
}

func TestClientErrorsKeepTheirCodeAndDetails(t *testing.T) {
	h := Handle(func(http.ResponseWriter, *http.Request) error {
		return NewError(http.StatusForbidden, CodeFeatureNotInPlan, "Not on your plan.").With("feature", "ai.assistant")
	})
	rec := serve(h, httptest.NewRequest("GET", "/", nil))
	got := errorBody(t, rec)
	if rec.Code != 403 || got["code"] != "feature_not_in_plan" || got["feature"] != "ai.assistant" || got["message"] != "Not on your plan." {
		t.Fatalf("status %d body %v", rec.Code, got)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Error("API responses must not be cached")
	}
}

func TestUnexpectedErrorsDoNotLeakDetails(t *testing.T) {
	h := Handle(func(http.ResponseWriter, *http.Request) error {
		return errors.New(`pq: relation "orders.secret_table" does not exist`)
	})
	rec := serve(h, httptest.NewRequest("GET", "/", nil))
	got := errorBody(t, rec)
	if rec.Code != 500 || got["code"] != "internal" || strings.Contains(rec.Body.String(), "secret_table") {
		t.Fatalf("status %d body %s", rec.Code, rec.Body)
	}
}

func TestWithDoesNotChangeTheOriginal(t *testing.T) {
	_ = ErrForbidden.With("permission", "orders.cancel")
	if ErrForbidden.Details != nil {
		t.Fatal("shared error values must not be mutated")
	}
}

func TestPanicsBecomeA500WithRequestID(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := RequestID(quiet)(AccessLog(Recover(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { panic("nil map") }))))
	rec := serve(h, httptest.NewRequest("GET", "/x", nil))
	if rec.Code != 500 || errorBody(t, rec)["code"] != "internal" {
		t.Fatalf("status %d body %s", rec.Code, rec.Body)
	}
	if len(rec.Header().Get("X-Request-Id")) < 8 {
		t.Error("missing request id")
	}
}

func TestRequestIDOnlyTrustsSafeValues(t *testing.T) {
	h := RequestID(slog.Default())(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))

	req := httptest.NewRequest("GET", "/", nil)
	req.Header.Set("X-Request-Id", "edge-1234abcd")
	if got := serve(h, req).Header().Get("X-Request-Id"); got != "edge-1234abcd" {
		t.Errorf("kept %q", got)
	}

	req = httptest.NewRequest("GET", "/", nil)
	req.Header.Set("X-Request-Id", "x\nfake log line")
	if got := serve(h, req).Header().Get("X-Request-Id"); strings.Contains(got, "fake") {
		t.Errorf("accepted an unsafe id %q", got)
	}
}

func TestDecodeJSON(t *testing.T) {
	type in struct {
		Name string `json:"name"`
	}
	cases := []struct {
		name, contentType, body string
		wantStatus              int
	}{
		{"ok", "application/json", `{"name":"Loom House"}`, 0},
		{"charset is fine", "application/json; charset=utf-8", `{"name":"x"}`, 0},
		{"form posts are refused", "application/x-www-form-urlencoded", `name=x`, 415},
		{"typo in a field name", "application/json", `{"nmae":"x"}`, 400},
		{"two values", "application/json", `{"name":"a"}{"name":"b"}`, 400},
		{"too large", "application/json", `{"name":"` + strings.Repeat("a", maxBodyBytes) + `"}`, 413},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			req := httptest.NewRequest("POST", "/", strings.NewReader(c.body))
			req.Header.Set("Content-Type", c.contentType)
			var v in
			err := DecodeJSON(httptest.NewRecorder(), req, &v)
			var e *Error
			switch {
			case c.wantStatus == 0 && err != nil:
				t.Fatalf("unexpected error %v", err)
			case c.wantStatus != 0 && (!errors.As(err, &e) || e.Status != c.wantStatus):
				t.Fatalf("got %v, want status %d", err, c.wantStatus)
			}
		})
	}
}
