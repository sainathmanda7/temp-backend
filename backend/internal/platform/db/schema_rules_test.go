package db_test

// Guardrails over the whole schema. When someone adds a table in a future
// migration and forgets row-level security, this fails before it can ship.

import (
	"context"
	"testing"

	"myntup/internal/platform/dbtest"
)

// globalTables belong to no brand (for example the plan catalogue). Adding a
// table here is a deliberate decision a reviewer should question.
var globalTables = map[string]bool{}

func TestEveryBrandTableIsIsolated(t *testing.T) {
	d := dbtest.Open(t)
	rows, err := d.Platform.Query(context.Background(), `
		SELECT n.nspname || '.' || c.relname,
		       c.relrowsecurity,
		       c.relforcerowsecurity,
		       EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid)
		FROM pg_class c
		JOIN pg_namespace n ON n.oid = c.relnamespace
		WHERE c.relkind IN ('r', 'p')
		  AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'public')
		  AND n.nspname NOT LIKE 'pg\_%'`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	checked := 0
	for rows.Next() {
		var table string
		var enabled, forced, hasPolicy bool
		if err := rows.Scan(&table, &enabled, &forced, &hasPolicy); err != nil {
			t.Fatal(err)
		}
		checked++
		if globalTables[table] {
			continue
		}
		if !enabled || !forced || !hasPolicy {
			t.Errorf("%s: row-level security enabled=%v forced=%v policy=%v; brand tables need all three (or add it to globalTables with a reason)",
				table, enabled, forced, hasPolicy)
		}
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if checked == 0 {
		t.Fatal("found no tables; are migrations applied?")
	}
}

// Views and SECURITY DEFINER functions run with their owner's rights, which
// skips row-level security. Views must use security_invoker; definer
// functions must not exist in our schemas without an explicit review.
func TestNothingQuietlyBypassesIsolation(t *testing.T) {
	d := dbtest.Open(t)
	ctx := context.Background()

	var views []string
	rows, _ := d.Platform.Query(ctx, `
		SELECT n.nspname || '.' || c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
		WHERE c.relkind IN ('v', 'm') AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\_%'
		  AND NOT coalesce('security_invoker=true' = ANY (c.reloptions), false)`)
	for rows.Next() {
		var v string
		_ = rows.Scan(&v)
		views = append(views, v)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if len(views) > 0 {
		t.Errorf("views without security_invoker bypass row-level security: %v", views)
	}

	var definers int
	if err := d.Platform.QueryRow(ctx, `
		SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
		WHERE p.prosecdef AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\_%'`).Scan(&definers); err != nil {
		t.Fatal(err)
	}
	if definers > 0 {
		t.Errorf("%d SECURITY DEFINER functions found; they run as the owner and skip row-level security", definers)
	}

	var bypass bool
	var owned int
	if err := d.Platform.QueryRow(ctx, `
		SELECT r.rolbypassrls, (SELECT count(*) FROM pg_class c WHERE c.relowner = r.oid)
		FROM pg_roles r WHERE r.rolname = 'myntup_app'`).Scan(&bypass, &owned); err != nil {
		t.Fatal(err)
	}
	if bypass || owned > 0 {
		t.Errorf("myntup_app must not bypass RLS (got %v) or own tables (owns %d)", bypass, owned)
	}
}
