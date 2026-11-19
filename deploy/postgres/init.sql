-- Runs once, when the local database volume is first created.
--
-- Three roles, so a bug in one place can't become a data leak:
--   myntup_owner     owns every table. Used ONLY by `myntup migrate`.
--   myntup_app       what the API and worker use. Not the owner, no BYPASSRLS:
--                    Postgres row-level security always applies to it.
--   myntup_platform  super-admin cross-brand views. BYPASSRLS; every write is audited.
--
-- These passwords are for your laptop only. Production passwords come from
-- environment variables and are never committed.

CREATE ROLE myntup_owner    LOGIN PASSWORD 'owner-dev-only';
CREATE ROLE myntup_app      LOGIN PASSWORD 'app-dev-only'      NOBYPASSRLS;
CREATE ROLE myntup_platform LOGIN PASSWORD 'platform-dev-only' BYPASSRLS;

CREATE DATABASE myntup      OWNER myntup_owner;
CREATE DATABASE myntup_test OWNER myntup_owner; -- used by `go test`

\connect myntup
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE myntup TO myntup_app, myntup_platform;

\connect myntup_test
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE myntup_test TO myntup_app, myntup_platform;
