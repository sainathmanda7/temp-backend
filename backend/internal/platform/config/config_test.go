package config

import (
	"strings"
	"testing"
)

func env(m map[string]string) func(string) string { return func(k string) string { return m[k] } }

func TestDevelopmentHasDefaults(t *testing.T) {
	c, err := Load(env(nil))
	if err != nil {
		t.Fatal(err)
	}
	if c.Env != EnvDevelopment || c.IsProduction() {
		t.Fatalf("env = %q", c.Env)
	}
	if !strings.HasPrefix(c.HTTPAddr, "127.0.0.1:") {
		t.Errorf("development should listen on localhost only, got %q", c.HTTPAddr)
	}
	if !strings.Contains(c.DatabaseURL, "myntup_app") || !strings.Contains(c.MigrateDatabaseURL, "myntup_owner") {
		t.Errorf("the API must use the app role and migrations the owner role")
	}
}

func TestProductionRefusesToGuessSecrets(t *testing.T) {
	_, err := Load(env(map[string]string{"MYNTUP_ENV": "production"}))
	if err == nil || !strings.Contains(err.Error(), "MYNTUP_DATABASE_URL") || !strings.Contains(err.Error(), "MYNTUP_MIGRATE_DATABASE_URL") {
		t.Fatalf("want an error naming both missing settings, got %v", err)
	}

	c, err := Load(env(map[string]string{"MYNTUP_ENV": "production", "MYNTUP_DATABASE_URL": "a", "MYNTUP_MIGRATE_DATABASE_URL": "b"}))
	if err != nil {
		t.Fatal(err)
	}
	if c.HTTPAddr != ":8080" || !c.IsProduction() {
		t.Errorf("got %+v", c)
	}
}

func TestUnknownEnvironment(t *testing.T) {
	if _, err := Load(env(map[string]string{"MYNTUP_ENV": "prod"})); err == nil {
		t.Fatal(`"prod" is a typo for "production" and must not fall back to development defaults`)
	}
}
