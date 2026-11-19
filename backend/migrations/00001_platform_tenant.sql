-- Foundation: grants, the tenant helper used by every isolation policy, and brands.

-- +goose Up

-- Tables created by migrations are owned by myntup_owner. The API (myntup_app)
-- may read and write them; row-level security still decides WHICH rows.
ALTER DEFAULT PRIVILEGES FOR ROLE myntup_owner GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO myntup_app, myntup_platform;
ALTER DEFAULT PRIVILEGES FOR ROLE myntup_owner GRANT USAGE, SELECT ON SEQUENCES TO myntup_app, myntup_platform;
ALTER DEFAULT PRIVILEGES FOR ROLE myntup_owner GRANT EXECUTE ON FUNCTIONS TO myntup_app, myntup_platform;

CREATE SCHEMA platform;
GRANT USAGE ON SCHEMA platform TO myntup_app, myntup_platform;

-- The brand the current transaction acts for, set by db.InTenantTx with
-- set_config('app.tenant_id', ..., true). Returns NULL when not set, and NULL
-- matches no rows, so forgetting to set it fails closed (sees nothing).
--
-- nullif(..., '') matters: once a pooled connection has run one tenant
-- transaction, the setting reads back as '' (not NULL) on that connection, and
-- ''::uuid would raise an error instead of quietly matching nothing.
-- +goose StatementBegin
CREATE FUNCTION platform.current_tenant_id() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '')::uuid
$$;
-- +goose StatementEnd

CREATE SCHEMA tenant;
GRANT USAGE ON SCHEMA tenant TO myntup_app, myntup_platform;

-- One row per brand. Settings (GSTIN, address) live in their own table later.
CREATE TABLE tenant.tenants (
    id         uuid PRIMARY KEY,
    slug       text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'),
    name       text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    status     text NOT NULL DEFAULT 'setup'
               CHECK (status IN ('provisioning', 'setup', 'live', 'suspended', 'pending_deletion', 'deleted')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE tenant.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant.tenants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenant.tenants
    USING (id = platform.current_tenant_id())
    WITH CHECK (id = platform.current_tenant_id());

-- +goose Down
DROP SCHEMA tenant CASCADE;
DROP SCHEMA platform CASCADE;
ALTER DEFAULT PRIVILEGES FOR ROLE myntup_owner REVOKE EXECUTE ON FUNCTIONS FROM myntup_app, myntup_platform;
ALTER DEFAULT PRIVILEGES FOR ROLE myntup_owner REVOKE USAGE, SELECT ON SEQUENCES FROM myntup_app, myntup_platform;
ALTER DEFAULT PRIVILEGES FOR ROLE myntup_owner REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLES FROM myntup_app, myntup_platform;
