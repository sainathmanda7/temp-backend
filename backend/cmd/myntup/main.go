// Command myntup is the whole backend in one binary.
//
//	myntup api                 serve the HTTP API
//	myntup migrate up          apply new database migrations
//	myntup migrate status      list migrations and whether they're applied
//	myntup migrate down        undo the latest migration
//	myntup migrate reset       undo all (development only)
//
// Settings come from MYNTUP_* environment variables; see internal/platform/config.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"myntup/internal/app"
	"myntup/internal/platform/config"
	"myntup/internal/platform/db"
)

const usage = `usage: myntup <command>

commands:
  api                         serve the HTTP API
  migrate up|down|status|reset  manage the database schema
`

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "myntup:", err)
		os.Exit(1)
	}
}

func run(args []string) error {
	if len(args) == 0 {
		fmt.Fprint(os.Stderr, usage)
		return errors.New("no command given")
	}
	cfg, err := config.Load(os.Getenv)
	if err != nil {
		return err
	}
	log := newLogger(cfg)
	slog.SetDefault(log)

	// Ctrl+C or a stop from Docker cancels ctx, which starts a graceful shutdown.
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	switch args[0] {
	case "api":
		return serveAPI(ctx, cfg, log)
	case "migrate":
		cmd := "up"
		if len(args) > 1 {
			cmd = args[1]
		}
		if cmd == "reset" && cfg.IsProduction() {
			return errors.New("migrate reset deletes every table and is disabled in production")
		}
		fmt.Printf("migrate %s (%s)\n", cmd, cfg.Env)
		return db.Migrate(ctx, cfg.MigrateDatabaseURL, cmd, os.Stdout)
	default:
		fmt.Fprint(os.Stderr, usage)
		return fmt.Errorf("unknown command %q", args[0])
	}
}

// Readable text on a laptop; JSON in production so log tools can search fields.
func newLogger(cfg config.Config) *slog.Logger {
	if cfg.IsProduction() {
		return slog.New(slog.NewJSONHandler(os.Stdout, nil))
	}
	return slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelDebug}))
}

func serveAPI(ctx context.Context, cfg config.Config, log *slog.Logger) error {
	database, err := db.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("%w (is Postgres running? try `npm run db:up`)", err)
	}
	defer database.Close()

	srv := &http.Server{
		Addr:    cfg.HTTPAddr,
		Handler: app.Handler(app.Deps{Log: log, DB: database}),
		// Timeouts stop slow or stuck clients from tying up the server.
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       2 * time.Minute,
		MaxHeaderBytes:    64 << 10,
	}

	errs := make(chan error, 1)
	go func() {
		log.Info("api listening", "addr", "http://"+cfg.HTTPAddr, "env", cfg.Env)
		errs <- srv.ListenAndServe()
	}()

	select {
	case err := <-errs:
		return err // could not start, e.g. the port is already in use
	case <-ctx.Done():
	}
	// Stop accepting new requests and give in-flight ones time to finish,
	// so a deploy never cuts off a checkout half way through.
	log.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}
