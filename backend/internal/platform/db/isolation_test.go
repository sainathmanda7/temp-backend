package db_test

// These tests are the safety net for the most damaging bug a multi-brand
// product can have: one brand seeing another brand's data. They run against a
// real Postgres, because the protection lives in Postgres.

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"myntup/internal/platform/db"
	"myntup/internal/platform/dbtest"
	"myntup/internal/platform/tenancy"
)

func newBrand(t *testing.T, d dbtest.Databases) uuid.UUID {
	t.Helper()
	id := uuid.Must(uuid.NewV7())
	slug := "test-" + strings.ReplaceAll(id.String(), "-", "")[20:]
	ctx := context.Background()
	if _, err := d.Platform.Exec(ctx, `INSERT INTO tenant.tenants (id, slug, name) VALUES ($1, $2, 'Test brand')`, id, slug); err != nil {
		t.Fatalf("create brand: %v", err)
	}
	t.Cleanup(func() { _, _ = d.Platform.Exec(ctx, `DELETE FROM tenant.tenants WHERE id = $1`, id) })
	return id
}

func visibleBrands(t *testing.T, conn *db.DB, ctx context.Context) []uuid.UUID {
	t.Helper()
	var ids []uuid.UUID
	err := conn.InTenantTx(ctx, func(tx pgx.Tx) error {
		rows, _ := tx.Query(ctx, `SELECT id FROM tenant.tenants`)
		var err error
		ids, err = pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return ids
}

func countWithoutBrand(t *testing.T, conn *db.DB) int {
	t.Helper()
	var n int
	err := conn.GlobalTx(context.Background(), func(tx pgx.Tx) error {
		return tx.QueryRow(context.Background(), `SELECT count(*) FROM tenant.tenants`).Scan(&n)
	})
	if err != nil {
		t.Fatalf("query without a brand must quietly see nothing, not fail: %v", err)
	}
	return n
}

func TestNoBrandSetSeesNothing(t *testing.T) {
	d := dbtest.Open(t)
	newBrand(t, d)
	newBrand(t, d)
	if n := countWithoutBrand(t, d.App); n != 0 {
		t.Fatalf("with no brand set the app saw %d brands; it must see 0", n)
	}
}

func TestBrandDataNeedsABrandInContext(t *testing.T) {
	d := dbtest.Open(t)
	err := d.App.InTenantTx(context.Background(), func(pgx.Tx) error { return nil })
	if !errors.Is(err, db.ErrNoTenant) {
		t.Fatalf("got %v, want ErrNoTenant", err)
	}
}

func TestBrandSeesOnlyItself(t *testing.T) {
	d := dbtest.Open(t)
	a, b := newBrand(t, d), newBrand(t, d)
	for _, id := range []uuid.UUID{a, b} {
		got := visibleBrands(t, d.App, tenancy.WithTenant(context.Background(), id))
		if len(got) != 1 || got[0] != id {
			t.Errorf("brand %s saw %v", id, got)
		}
	}
}

// A connection pool reuses connections. The brand setting from one request
// must not survive into the next request that gets the same connection.
func TestPooledConnectionForgetsTheBrand(t *testing.T) {
	d := dbtest.Open(t)
	a, b := newBrand(t, d), newBrand(t, d)
	ctx := context.Background()
	single, err := db.Open(ctx, dbtest.AppURL("&pool_max_conns=1")) // every call shares one connection
	if err != nil {
		t.Fatal(err)
	}
	defer single.Close()

	if got := visibleBrands(t, single, tenancy.WithTenant(ctx, a)); len(got) != 1 {
		t.Fatalf("brand A saw %v", got)
	}
	if n := countWithoutBrand(t, single); n != 0 {
		t.Fatalf("the next transaction on the same connection saw %d brands", n)
	}
	if got := visibleBrands(t, single, tenancy.WithTenant(ctx, b)); len(got) != 1 || got[0] != b {
		t.Fatalf("brand B, on A's old connection, saw %v", got)
	}
}

func TestCannotWriteAnotherBrand(t *testing.T) {
	d := dbtest.Open(t)
	a, b := newBrand(t, d), newBrand(t, d)
	ctx := tenancy.WithTenant(context.Background(), a)

	err := d.App.InTenantTx(ctx, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `UPDATE tenant.tenants SET name = 'Hijacked' WHERE id = $1`, b)
		if err == nil && tag.RowsAffected() != 0 {
			t.Errorf("brand A updated brand B")
		}
		return err
	})
	if err != nil {
		t.Fatal(err)
	}

	planted := uuid.Must(uuid.NewV7())
	// If isolation is ever broken this insert succeeds; clean it up so one failure doesn't cascade into other tests.
	t.Cleanup(func() {
		_, _ = d.Platform.Exec(context.Background(), `DELETE FROM tenant.tenants WHERE id = $1`, planted)
	})
	err = d.App.InTenantTx(ctx, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `INSERT INTO tenant.tenants (id, slug, name) VALUES ($1, $2, 'Planted')`, planted, "planted-"+planted.String()[24:])
		return err
	})
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "42501" { // insufficient_privilege: row-level security refused it
		t.Fatalf("brand A created a row for another brand; got %v", err)
	}
}

func TestFailedWorkIsRolledBack(t *testing.T) {
	d := dbtest.Open(t)
	a := newBrand(t, d)
	ctx := tenancy.WithTenant(context.Background(), a)
	boom := errors.New("payment failed half way")

	err := d.App.InTenantTx(ctx, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `UPDATE tenant.tenants SET name = 'Half done' WHERE id = $1`, a); err != nil {
			return err
		}
		return boom
	})
	if !errors.Is(err, boom) {
		t.Fatalf("got %v", err)
	}
	var name string
	if err := d.Platform.QueryRow(context.Background(), `SELECT name FROM tenant.tenants WHERE id = $1`, a).Scan(&name); err != nil {
		t.Fatal(err)
	}
	if name != "Test brand" {
		t.Fatalf("name = %q; the failed transaction's write was kept", name)
	}
}
