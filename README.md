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

There is no backend yet. In development the console runs against a mock API
inside the browser (`apps/console/src/mocks`), filled with six months of
believable orders for a sample brand, "Loom House". The mock follows the same
rules the Go backend will: plan features, role permissions, 404s for things
you may not see.

To show how the console adapts per customer, open the account menu (bottom
left) and switch the sample store's **plan** (Starter / Growth / Pro) or your
**role** (Owner, Manager, Packer, Accountant, Support).

## Check your work

```sh
npm run typecheck    # TypeScript, strict
npm test             # unit tests (Vitest)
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
docs                  architecture, design direction, research screenshots
```

## Rules that keep this codebase cheap to change

- **Money is integer paise** everywhere; format only at the edge (`formatMoney`).
- **Pages compose `@myntup/ui`.** No raw colours, no one-off buttons or tables.
- **The API contract lives in `@myntup/api-types`.** Change it first, then both sides.
- **The server is the gatekeeper.** The UI hides and locks things for comfort; the API refuses them for real.
- **Filters live in the URL**, so refresh, Back and shared links work.
