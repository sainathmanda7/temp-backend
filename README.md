# myntup

The commerce back office behind Indian D2C brands' own websites and apps:
orders, stock, customers, sales insights and AI answers in one console.
Brand websites are custom-built per brand and talk to myntup through the
Storefront API. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full design.

## Run it

Needs Node 22 or newer.

```sh
npm install
npm run dev          # console at http://localhost:5173, with a sample store
```

Until the backend serves these pages, the console runs against a mock API
inside the browser (`apps/console/src/mocks`), filled with six months of
believable orders for a sample brand, "Loom House". The mock follows the same
rules the Go backend will: plan features, role permissions, 404s for things
you may not see.

To show how the console adapts per customer, open the account menu (bottom
left) and switch the sample store's **plan** (Starter / Growth / Pro) or your
**role** (Owner, Manager, Packer, Accountant, Support).

## Run the backend

Needs Go 1.26 and Docker Desktop.

```sh
npm run db:up        # Postgres on 127.0.0.1:5433 (data kept between runs)
npm run migrate      # apply database changes   (npm run migrate -- status)
npm run api          # API at http://127.0.0.1:8080  (try /healthz, /readyz)
npm run db:psql      # SQL prompt, as the database superuser
npm run db:reset     # wipe local data and start fresh
```

The backend is one Go program (`backend/cmd/myntup`) with sub-commands.
Every brand's data is isolated by Postgres row-level security: code reads
brand data only through `db.InTenantTx`, and with no brand set a query sees
nothing. `backend/internal/platform/db/*_test.go` proves it against a real
database, and fails the build if a new table forgets the rules.

## Check your work

```sh
npm run typecheck    # TypeScript, strict
npm test             # frontend tests (Vitest)
npm run test:backend # backend tests (needs `npm run db:up`; skipped without it)
npm run build        # production build of the console
npm run format       # Prettier, sorts Tailwind classes too
```

## Layout

```
apps/console          brand console (React 19, Vite, React Router, TanStack Query)
  src/app             shell, navigation, routes
  src/features/*      one folder per page (orders, inventory, reports, ...)
  src/entitlements    plan + role gating: available / locked / hidden
  src/mocks           in-browser fake API and sample data (dev only)
packages/ui           design system: tokens (theme.css), components, charts, formatting
packages/api-types    the API contract shared by frontend and backend
backend/cmd/myntup    the Go binary: `api`, `migrate`
backend/internal      platform/ (db, http, config, tenancy) and, soon, one folder per module
backend/migrations    every schema change, in order, embedded in the binary
deploy                docker-compose for local Postgres, database roles
docs                  architecture, design direction
```

## Rules that keep this codebase cheap to change

- **Money is integer paise** everywhere; format only at the edge (`formatMoney`).
- **Pages compose `@myntup/ui`.** No raw colours, no one-off buttons or tables.
- **The API contract lives in `@myntup/api-types`.** Change it first, then both sides.
- **The server is the gatekeeper.** The UI hides and locks things for comfort; the API refuses them for real.
- **Filters live in the URL**, so refresh, Back and shared links work.
