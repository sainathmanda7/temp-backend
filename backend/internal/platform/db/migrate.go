package db

import (
	"context"
	"database/sql"
	"fmt"
	"io"

	_ "github.com/jackc/pgx/v5/stdlib" // registers the "pgx" database/sql driver
	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/lock"

	"myntup/migrations"
)

// Migrate applies or inspects schema changes. url must connect as myntup_owner.
//
// command is "up" (apply all new), "down" (undo the latest), "reset" (undo all;
// never allowed in production, the caller checks) or "status".
// A Postgres advisory lock means two servers starting at once can't both migrate.
func Migrate(ctx context.Context, url, command string, out io.Writer) error {
	sqlDB, err := sql.Open("pgx", url)
	if err != nil {
		return fmt.Errorf("migrate: open: %w", err)
	}
	defer sqlDB.Close()

	locker, err := lock.NewPostgresSessionLocker()
	if err != nil {
		return err
	}
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS, goose.WithSessionLocker(locker))
	if err != nil {
		return fmt.Errorf("migrate: %w", err)
	}

	report := func(results []*goose.MigrationResult) {
		for _, r := range results {
			fmt.Fprintf(out, "  %-6s %s (%s)\n", r.Direction, r.Source.Path, r.Duration.Round(1e6))
		}
	}
	switch command {
	case "up":
		results, err := p.Up(ctx)
		report(results)
		if err == nil && len(results) == 0 {
			fmt.Fprintln(out, "  database is up to date")
		}
		return err
	case "down":
		r, err := p.Down(ctx)
		if r != nil {
			report([]*goose.MigrationResult{r})
		}
		return err
	case "reset":
		results, err := p.DownTo(ctx, 0)
		report(results)
		return err
	case "status":
		statuses, err := p.Status(ctx)
		for _, s := range statuses {
			applied := "pending"
			if s.State == goose.StateApplied {
				applied = "applied " + s.AppliedAt.Format("2006-01-02 15:04")
			}
			fmt.Fprintf(out, "  %-24s %s\n", applied, s.Source.Path)
		}
		return err
	default:
		return fmt.Errorf("migrate: unknown command %q (use up, down, reset or status)", command)
	}
}
