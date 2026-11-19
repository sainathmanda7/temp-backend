// Package config reads settings from environment variables.
//
// In development every setting has a safe default, so `go run ./cmd/myntup api`
// just works against the local Docker database. In production nothing secret
// has a default: a missing setting stops the program at start-up instead of
// silently connecting to the wrong place.
package config

import (
	"fmt"
	"strings"
)

const (
	EnvDevelopment = "development"
	EnvProduction  = "production"
)

type Config struct {
	Env string
	// HTTPAddr is where the API listens, for example ":8080".
	HTTPAddr string
	// DatabaseURL connects as myntup_app: the role that row-level security always applies to.
	DatabaseURL string
	// MigrateDatabaseURL connects as myntup_owner. Used only by `myntup migrate`.
	MigrateDatabaseURL string
}

func (c Config) IsProduction() bool { return c.Env == EnvProduction }

// Load reads the configuration. getenv is usually os.Getenv; tests pass a fake.
func Load(getenv func(string) string) (Config, error) {
	c := Config{
		Env:                strings.TrimSpace(getenv("MYNTUP_ENV")),
		HTTPAddr:           getenv("MYNTUP_HTTP_ADDR"),
		DatabaseURL:        getenv("MYNTUP_DATABASE_URL"),
		MigrateDatabaseURL: getenv("MYNTUP_MIGRATE_DATABASE_URL"),
	}
	if c.Env == "" {
		c.Env = EnvDevelopment
	}

	switch c.Env {
	case EnvDevelopment:
		c.HTTPAddr = or(c.HTTPAddr, "127.0.0.1:8080") // laptop only, not your Wi-Fi network
		c.DatabaseURL = or(c.DatabaseURL, "postgres://myntup_app:app-dev-only@127.0.0.1:5433/myntup?sslmode=disable")
		c.MigrateDatabaseURL = or(c.MigrateDatabaseURL, "postgres://myntup_owner:owner-dev-only@127.0.0.1:5433/myntup?sslmode=disable")
	case EnvProduction:
		c.HTTPAddr = or(c.HTTPAddr, ":8080")
		var missing []string
		if c.DatabaseURL == "" {
			missing = append(missing, "MYNTUP_DATABASE_URL")
		}
		if c.MigrateDatabaseURL == "" {
			missing = append(missing, "MYNTUP_MIGRATE_DATABASE_URL")
		}
		if len(missing) > 0 {
			return Config{}, fmt.Errorf("config: missing required settings: %s", strings.Join(missing, ", "))
		}
	default:
		return Config{}, fmt.Errorf("config: MYNTUP_ENV must be %q or %q, got %q", EnvDevelopment, EnvProduction, c.Env)
	}
	return c, nil
}

func or(v, fallback string) string {
	if v == "" {
		return fallback
	}
	return v
}
