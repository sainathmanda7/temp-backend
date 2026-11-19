// Package dbtest gives tests a migrated database, using the myntup_test
// database created by deploy/postgres/init.sql.
//
// If Postgres isn't running the tests are skipped with a hint, so `go test`
// still works on a laptop without Docker. CI sets MYNTUP_REQUIRE_DB=1 to make
// a missing database a failure instead.
package dbtest

import (
	"context"
	"io"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"myntup/internal/platform/db"
)

func url(user, password string) string {
	host := os.Getenv("MYNTUP_TEST_DB_HOST")
	if host == "" {
		host = "127.0.0.1:5433"
	}
	return "postgres://" + user + ":" + password + "@" + host + "/myntup_test?sslmode=disable"
}

// AppURL connects as myntup_app. extra is appended as query parameters, e.g. "&pool_max_conns=1".
func AppURL(extra string) string { return url("myntup_app", "app-dev-only") + extra }

var (
	migrateOnce sync.Once
	migrateErr  error
)

// Databases are the three ways tests connect, matching production roles.
type Databases struct {
	// App is what the API uses: row-level security applies.
	App *db.DB
	// Platform bypasses row-level security. Tests use it to set up rows for several brands.
	Platform *pgxpool.Pool
}

// Open migrates the test database (once per test binary) and connects.
// Tests share one database and may run in parallel, so they must create their
// own rows with fresh IDs and never assume a table is empty.
func Open(t testing.TB) Databases {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	migrateOnce.Do(func() {
		migrateErr = db.Migrate(ctx, url("myntup_owner", "owner-dev-only"), "up", io.Discard)
	})
	if migrateErr != nil {
		if os.Getenv("MYNTUP_REQUIRE_DB") == "" {
			t.Skipf("Postgres not available (start it with `npm run db:up`): %v", migrateErr)
		}
		t.Fatalf("migrate test database: %v", migrateErr)
	}

	app, err := db.Open(ctx, url("myntup_app", "app-dev-only"))
	if err != nil {
		t.Fatalf("connect as app: %v", err)
	}
	t.Cleanup(app.Close)

	platform, err := pgxpool.New(ctx, url("myntup_platform", "platform-dev-only"))
	if err != nil {
		t.Fatalf("connect as platform: %v", err)
	}
	t.Cleanup(platform.Close)

	return Databases{App: app, Platform: platform}
}
