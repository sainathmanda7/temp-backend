// Package db is the only way the API talks to Postgres.
//
// There is deliberately no method that hands out a bare connection. Brand data
// is read and written inside InTenantTx, which tells Postgres which brand the
// transaction is for; row-level security then hides every other brand's rows,
// even if a query forgets a WHERE tenant_id = ... clause.
package db

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"myntup/internal/platform/tenancy"
)

// ErrNoTenant means brand data was requested without an authenticated brand.
// It is a programming error, never a user error.
var ErrNoTenant = errors.New("db: no tenant in context")

type DB struct {
	pool *pgxpool.Pool
}

// Open connects and checks the database answers, so a wrong URL fails at start-up.
func Open(ctx context.Context, url string) (*DB, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, fmt.Errorf("db: parse url: %w", err) // the URL itself may hold a password: don't echo it
	}
	cfg.ConnConfig.RuntimeParams["application_name"] = "myntup"
	// A runaway query must not hold a connection forever. Reports that need
	// longer can raise it inside their own transaction with SET LOCAL.
	cfg.ConnConfig.RuntimeParams["statement_timeout"] = "15s"
	cfg.ConnConfig.RuntimeParams["idle_in_transaction_session_timeout"] = "30s"
	cfg.ConnConfig.RuntimeParams["timezone"] = "UTC" // store UTC; show IST in the UI

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("db: connect: %w", err)
	}
	d := &DB{pool: pool}
	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := d.Ping(pingCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("db: ping: %w", err)
	}
	return d, nil
}

func (d *DB) Close() { d.pool.Close() }

func (d *DB) Ping(ctx context.Context) error { return d.pool.Ping(ctx) }

// InTenantTx runs fn in a transaction scoped to the brand in ctx.
//
// The brand is set with set_config(..., is_local => true), so it ends with the
// transaction and a pooled connection can never carry it into the next request.
// If fn returns an error (or panics) everything it wrote is rolled back.
func (d *DB) InTenantTx(ctx context.Context, fn func(pgx.Tx) error) error {
	tenantID, ok := tenancy.TenantID(ctx)
	if !ok {
		return ErrNoTenant
	}
	return pgx.BeginFunc(ctx, d.pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "SELECT set_config('app.tenant_id', $1, true)", tenantID.String()); err != nil {
			return fmt.Errorf("db: set tenant: %w", err)
		}
		return fn(tx)
	})
}

// GlobalTx runs fn in a transaction with no brand set. Use it only for tables
// that belong to no brand (users, plans, features). Brand tables return no rows here.
func (d *DB) GlobalTx(ctx context.Context, fn func(pgx.Tx) error) error {
	return pgx.BeginFunc(ctx, d.pool, fn)
}
