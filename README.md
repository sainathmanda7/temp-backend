# myntup

The commerce back office behind Indian D2C brands' own websites and apps:
orders, stock, customers, sales insights and AI answers in one console.

myntup does **not** build the brands' shops. Each brand's website or app is
custom-built and talks to myntup through the Storefront API. myntup is:

- a **Go backend** (the API, one database for all brands, each brand's data isolated),
- a **brand console** (React) where a brand's staff run their store,
- a **super-admin panel** (coming) where we decide which brand gets which features.

The full design is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). How we work
together is in [CONTRIBUTING.md](CONTRIBUTING.md).

## Where things stand

| Part                             | Status                                                                             |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| Brand console (`apps/console`)   | Working, on **sample data** served by a fake API inside the browser                |
| Design system (`packages/ui`)    | Working                                                                            |
| Go backend (`backend`)           | Foundation: server, database, brand isolation. No logins or business endpoints yet |
| Super-admin panel (`apps/admin`) | Not started                                                                        |

---

## 1. Install the tools (once)

| Tool           | Version           | Check with         | Get it                                                       |
| -------------- | ----------------- | ------------------ | ------------------------------------------------------------ |
| Git            | any recent        | `git --version`    | preinstalled on macOS, or [git-scm.com](https://git-scm.com) |
| Node.js        | **22 or newer**   | `node --version`   | [nodejs.org](https://nodejs.org) (LTS)                       |
| Go             | **1.26 or newer** | `go version`       | [go.dev/dl](https://go.dev/dl)                               |
| Docker Desktop | any recent        | `docker --version` | [docker.com](https://www.docker.com/products/docker-desktop) |

Only Node is needed to work on the console. Go and Docker are for the backend.

The commands below are for macOS or Linux. On Windows, use
[WSL 2](https://learn.microsoft.com/windows/wsl/install) and run everything inside it.

## 2. Get the code

```sh
git clone https://github.com/JaipreethTiruvaipati/myntup.git
cd myntup
npm install
```

`npm install` installs the packages for every app at once (this repo is an
npm workspace). Run it again whenever `package-lock.json` changes after a pull.

## 3. Run the console (frontend)

```sh
npm run dev
```

Open **http://localhost:5173**. You'll see "Loom House", a sample brand with
six months of believable orders. Nothing is real: reload the page and any
order you packed or cancelled goes back to how it was.

Things worth trying:

- **Orders → To pack**, open an order, press **Mark as packed**.
- **Ask myntup**: click a suggested question, then "How this was worked out".
- Click your name at the **bottom left**. Switch the sample store's **plan**
  (Starter locks Reports and Ask) or your **role** (Packer only sees packing work).
  This is how the console adapts to what each brand pays for and what each person may do.

## 4. Run the backend

Start **Docker Desktop** first (the whale icon must be steady, not animating). Then:

```sh
npm run db:up      # start Postgres in Docker (first time downloads it, ~1 min)
npm run migrate    # create the tables
npm run api        # start the API on http://127.0.0.1:8080
```

Check it: open http://127.0.0.1:8080/healthz, which should show `{"status":"ok"}`.
Stop the API with **Ctrl + C**. The database keeps running in the background
until `npm run db:down`; its data survives restarts.

The console does not call the Go backend yet; it still uses its sample data.
That switch happens once the backend serves logins and the session.

## 5. Check your work

Run this before every push. It is exactly what a reviewer will expect to pass:

```sh
npm run check
```

It runs, in order:

| Command                | What it checks                                                              |
| ---------------------- | --------------------------------------------------------------------------- |
| `npm run format:check` | Prettier formatting (fix with `npm run format`)                             |
| `npm run typecheck`    | TypeScript, strict                                                          |
| `npm test`             | Frontend tests (Vitest)                                                     |
| `npm run lint:backend` | Go formatting and `go vet` (fix formatting with `cd backend && gofmt -w .`) |
| `npm run test:backend` | Backend tests, against the real database                                    |
| `npm run build`        | Production build of the console                                             |

Backend tests need `npm run db:up` first. Without the database they are
**skipped** (shown as `ok` but not run), so start it before trusting a green result.

## All commands

| Command                     | Does                                                 |
| --------------------------- | ---------------------------------------------------- |
| `npm run dev`               | Console at http://localhost:5173 with sample data    |
| `npm run api`               | Go API at http://127.0.0.1:8080                      |
| `npm run db:up` / `db:down` | Start / stop local Postgres (data kept)              |
| `npm run db:reset`          | **Delete all local data** and start a fresh database |
| `npm run db:psql`           | SQL prompt on the local database                     |
| `npm run migrate`           | Apply new database changes                           |
| `npm run migrate -- status` | List database changes and whether each is applied    |
| `npm run check`             | Everything in section 5                              |

## Project layout

```
apps/console            brand console (React 19, Vite, React Router, TanStack Query)
  src/app               shell, navigation, routes
  src/features/*        one folder per page (orders, inventory, reports, ...)
  src/entitlements      plan + role gating: available / locked / hidden
  src/mocks             the fake API and sample data (development only)
packages/ui             design system: colours (theme.css), components, charts, formatting
packages/api-types      the API contract shared by frontend and backend
backend/cmd/myntup      the Go program: `myntup api`, `myntup migrate`
backend/internal        platform/ (db, http, config, tenancy) and, later, one folder per module
backend/migrations      every database change, in order, built into the program
deploy                  docker-compose for local Postgres, database roles
docs                    architecture, design direction
```

## How the pieces fit

```
brand console (React) ──/api/v1──▶ fake API in the browser   (today)
                                 ▶ Go API ──▶ Postgres        (soon: switch with VITE_USE_MOCKS=false)
brand's own website ──/storefront/v1──▶ Go API               (Phase 3)
```

The fake API (`apps/console/src/mocks`) follows the same contract and rules as
the real one: plan features, role permissions, "not found" for things you may
not see. So pages built against it work unchanged against the Go API.

## Rules that keep this codebase cheap to change

- **Money is integer paise** everywhere (₹499.00 is `49900`). Format only on screen, with `formatMoney`.
- **Pages are built from `@myntup/ui`.** No raw colours, no one-off buttons or tables.
- **The API contract lives in `packages/api-types`.** Change it first, then the fake API, then the backend.
- **The server is the gatekeeper.** The console hides and locks things for comfort; the API refuses them for real.
- **Every brand's data is isolated by the database itself** (Postgres row-level security).
  Backend code reads brand data only through `db.InTenantTx`. A test fails the build if a new table forgets this.
- **Filters live in the URL**, so refresh, Back and shared links keep your place.

## Troubleshooting

| Problem                                     | Fix                                                                               |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| `Cannot connect to the Docker daemon`       | Open Docker Desktop and wait until it says it's running                           |
| `port 5433 is already allocated`            | Something else uses that port. `docker ps` to find it, or stop the other Postgres |
| `npm run api` says `address already in use` | An API is already running in another terminal; stop it with Ctrl + C              |
| `db: ping: ... connection refused`          | The database isn't running: `npm run db:up`                                       |
| Database is in a strange state              | `npm run db:reset && npm run migrate` (deletes local data only)                   |
| Console shows a blank page                  | Check the terminal running `npm run dev` for errors, then hard-reload the browser |
| `Cannot find module '@myntup/...'`          | Run `npm install` from the repo root, not inside an app folder                    |
