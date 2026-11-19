# myntup architecture (v0.2, draft for approval)

Status: **proposed, 19 Nov 2026**. Nothing past the console scaffold is built until this is approved.
Inputs: four reviews (UI/UX research, bug hunt of the console scaffold, modularity and entitlements, authentication and authorization), plus hosting and cost planning.

---

## 1. What myntup is

myntup is the **commerce backend and operations console** for Indian D2C brands.

- Each brand (a **tenant**) has its own custom website or app, built separately by us. That site calls myntup's **Storefront API** for products, carts, checkout, payments, shopper accounts, order history and AI search.
- Brand staff use the **myntup console** to run orders, products, stock, customers, insights and the AI assistant, and to manage their API keys and webhooks.
- We, the platform owner, use the **super-admin panel** to create brands and decide **exactly which features and limits each brand gets**.

```mermaid
flowchart LR
  subgraph Brand["Each brand (tenant)"]
    Site["Custom website / app\n(loomhouse.in)"]
    Staff["Brand staff\n(owner, manager, packer)"]
  end
  Shopper((Shopper)) --> Site
  Site -- "Storefront API\npk_ key + shopper token" --> API
  Staff -- "console.myntup.com\nsession cookie" --> API
  Founder((myntup super-admin)) -- "admin.myntup.com\nsession + TOTP" --> API
  BrandServer["Brand's own server / ERP"] -- "Server API\nsk_ key" --> API
  API["myntup Go backend\n(one binary, modules)"] --> PG[("PostgreSQL\none DB, schema per module,\nRow-Level Security per tenant")]
  API -- signed webhooks --> BrandServer
  Razorpay["Payment gateway"] -- signed webhooks --> API
  API --> R2["Object storage\n(product images)"]
  API --> LLM["LLM API\n(AI assistant)"]
```

### Design rules everything follows

1. **Features are code, plans are data, the backend is the gatekeeper.** Code only ever asks "does this tenant have feature `ai.assistant`?", never "is this tenant on Pro?".
2. **One database, strict tenant isolation.** Every tenant row has `tenant_id`. Postgres Row-Level Security makes leaking one brand's data to another impossible even when a query forgets the filter.
3. **Modules own their data.** One Go binary, but each module has its own schema and talks to other modules only through Go interfaces or events. Any module can later be split into its own service without a rewrite.
4. **Tenant identity always comes from the authenticated caller**, never from a request body or URL.
5. **Spend nothing until a brand pays.** Free tiers and one small server, using standard Postgres, Docker and environment-variable config so we can move to bigger AWS services later without code changes.

---

## 2. Repository layout

```
myntup/
  apps/
    console/          React app for brand staff (console.myntup.com)
    admin/            React app for myntup super-admin (admin.myntup.com)
  packages/
    ui/               Shared design system (tokens, components, charts)
    api-types/        TypeScript types generated from the OpenAPI spec
  backend/            Go module
    cmd/myntup/       One binary. Subcommands: api | worker | migrate | admin-seed
    api/openapi.yaml  The API contract (source of truth for both sides)
    internal/platform/   Shared plumbing, no business logic
      db/        Connection pools, InTenantTx (sets tenant for RLS), migrations runner
      httpx/     Router, error writer, request id, rate limit, idempotency
      authz/     Principal, permission registry, Need(feature, permission)
      events/    Outbox writer and dispatcher
      audit/     Append-only audit writer
    internal/modules/<name>/
      module.go  Registration (routes, features, limits, event subscriptions, provisioning)
      api.go     The only package other modules may import (interface + DTOs + events)
      internal/  domain, service, store, http: private, enforced by the Go compiler
    migrations/NNNNN_<module>_*.sql   one ordered sequence for all modules, embedded in the binary
  deploy/             docker-compose.yml, Caddyfile, backup scripts
  docs/
```

**API contract.** `backend/api/openapi.yaml` describes every endpoint.
- TypeScript types for both React apps are generated from it (`openapi-typescript`), so the frontend and backend cannot drift.
- Until the backend exists, `apps/console/src/api/types.ts` is the hand-written draft of that contract and the in-browser mocks follow it.

---

## 3. Backend modules

| Module | Owns (schema) | Kind | Feature key(s) |
|---|---|---|---|
| identity | users, sessions, memberships, roles, invites, API keys | core | none |
| tenant | tenants, settings (GSTIN, address, currency) | core | none |
| entitlements | features, plans, subscriptions, overrides, usage | core | none |
| audit | audit events | core | none |
| notifications | email/WhatsApp templates, outbox for messages | core | none |
| catalog | products, variants, categories, prices | base | `catalog` |
| inventory | locations, stock levels, adjustments | base | `inventory`, add-on `inventory.multi_location` |
| customers | brand customer profiles (console view) | base | `customers` |
| storefront | storefront apps, publishable keys, allowed origins, carts, shopper accounts, OTP | base | `storefront.api` |
| orders | orders, lines, fulfillment, returns, NDR/RTO | base | `orders` |
| payments | gateway accounts, payments, refunds, inbound gateway events | base | (part of `storefront.api`) |
| shipping | couriers, AWBs, pincode serviceability (v2) | add-on | `shipping` |
| promotions | coupons, discounts (v2) | add-on | `promotions` |
| webhooks | endpoints, deliveries, signing secrets | add-on | `webhooks` |
| analytics | reporting queries over an events table (ClickHouse later) | add-on | `insights.reports` |
| ai | assistant, AI search for storefronts | add-on | `ai.assistant`, `ai.search` |
| channels | marketplace connectors (later) | add-on | `channels.marketplaces` |

- **Core** modules are never gated.
- **Base** modules are in every plan but still gated, so a custom deal like "inventory only" needs no code change.
- **Add-ons** are what plans and per-tenant overrides switch on.

**How a module plugs in.** Every module implements one interface:

```go
type Module interface {
    Name() string
    Features() []entitlements.FeatureDef   // keys this module defines
    Limits() []entitlements.LimitDef
    MountConsole(r chi.Router, g Gate)     // /api/v1 on console host
    MountStorefront(r chi.Router, g Gate)  // /storefront/v1 on api host
    Subscriptions() []events.Subscription  // each declares its RequiredFeature
    Provision(ctx context.Context, tenantID uuid.UUID) error // idempotent defaults for a new tenant
    Purge(ctx context.Context, tenantID uuid.UUID) error
}
```

Adding a module means: a new folder, one line in `main.go`, its feature keys, and its migrations. Every route is mounted for every tenant, and the gate decides per request.

**Rules that keep modules splittable** (checked in CI):

- No SQL joins or foreign keys across schemas.
- Reads go through the other module's Go interface.
- Side effects go through **domain events written to an outbox table in the same transaction** (for example `order.placed`). A dispatcher delivers them, in-process today and through a queue (SQS or NATS) later.

---

## 4. Tenancy and data isolation

- One PostgreSQL database. **Schema per module** (`catalog.products`, `orders.orders`, ...).
- Every tenant table: `tenant_id uuid NOT NULL`, `ENABLE` **and** `FORCE ROW LEVEL SECURITY`, policy `tenant_id = current_setting('app.tenant_id', true)::uuid`. A missing setting matches no rows, so it fails closed.
- Repositories get a database handle **only** through `db.InTenantTx(ctx, fn)`. It begins a transaction and runs `set_config('app.tenant_id', <from authenticated principal>, true)`. The setting is local to that transaction, so pooled connections never leak a tenant.
- Database roles:

  | Role | Used by | Rights |
  |---|---|---|
  | `myntup_owner` | migrations only | owns tables |
  | `myntup_app` | the API and worker | no BYPASSRLS, not the owner |
  | `myntup_platform` | super-admin cross-tenant views only | BYPASSRLS, every write audited |

- Use UUIDs (v7) for IDs, never sequential numbers in URLs. A resource that belongs to another tenant returns **404, not 403**.
- Mandatory tests:
  - The app role with no tenant set sees 0 rows.
  - Every route is called with tenant A's credentials and tenant B's IDs and must return 404.

---

## 5. Who can sign in and how (authentication)

| Principal | Where | Credential | Notes |
|---|---|---|---|
| Brand staff | `console.myntup.com` (SPA and `/api/v1` on the **same origin**) | `__Host-mu_sess` cookie, opaque token, hashed in DB | Email+password (argon2id) or Google. **TOTP 2FA required for owners.** 7-day idle, 30-day absolute. |
| myntup super-admin | `admin.myntup.com` | `__Host-mu_admin` cookie, separate `platform.staff` table | Password + **mandatory TOTP**. Cloudflare Access (free) in front. 8-hour sessions. |
| Brand website or app | `api.myntup.com/storefront/v1` | `X-Publishable-Key: pk_live_…` / `pk_test_…` | Public key; maps to tenant + storefront + environment. CORS only for that storefront's registered origins. |
| Shopper | through the brand site | `Authorization: Bearer shs_…` (opaque, hashed) | **Phone OTP** (WhatsApp first, SMS fallback). Account is per brand. Guest checkout uses cart tokens. |
| Brand's server / ERP | `api.myntup.com/server/v1` | `Authorization: Bearer sk_live_…` with scopes | Shown once, stored as hash, rejected if sent from a browser. |
| Payment gateway, courier | `hooks.myntup.com/in/{provider}/{endpoint}` | HMAC signature | Verify over raw body, dedupe by event id, re-fetch from the gateway before marking paid. |

**Why we build auth ourselves instead of using Auth0 or Clerk.** Those charge per monthly user, and every shopper of every brand would count. Opaque Postgres sessions with standard Go libraries cost about 1,500 lines of code and nothing per month:
- `argon2` for password hashing
- `pquerna/otp` for TOTP
- `go-oidc` for Google sign-in
- `x/time/rate` for rate limiting

**Shopper token on the web.** The brand's Next.js server acts as a backend-for-frontend and keeps `shs_` in an httpOnly cookie on the brand's domain, so browser JavaScript never sees it. Mobile apps keep it in the Keychain or Keystore.

**OTP cost protection.** SMS pumping is the biggest money risk.
- WhatsApp authentication templates first, SMS with DLT registration as fallback.
- Cloudflare Turnstile (free) on OTP start.
- Limits per phone (1 per 30 s, 5 per hour, 10 per day), per IP and per tenant per day, plus a global spend circuit breaker.
- +91 numbers only by default.
- A brand can bring its own OTP provider (BYO) above its quota.

**CSRF on the console.** `SameSite=Lax`, Go 1.25 `http.CrossOriginProtection`, and mutations must send JSON plus an `X-Myntup-Tenant` header. If that header doesn't match the session's active tenant, the API returns `409 tenant_changed`, which stops a stale browser tab from acting on the wrong brand.

---

## 6. Who can do what (authorization)

Every request passes three checks, in this order:

```
1. Entitlement  – does the BRAND have the feature?   → 403 feature_not_in_plan / limit_reached / tenant_read_only
2. Permission   – may this USER do this action?      → 403 forbidden
3. Ownership    – does the row belong to this tenant? → enforced by RLS, shows as 404
```

```go
r.With(Need(feature.Orders, perm.OrdersFulfill)).Post("/orders/{id}/fulfillment", h.Fulfill)
```

A test walks every route and **fails the build if a route declares neither `Need(...)` nor `Public()`**.

**Permissions** are Go constants. The current list:

`orders.read`, `orders.fulfill`, `orders.cancel`, `orders.refund`, `products.read`, `products.write`, `inventory.read`, `inventory.adjust`, `customers.read`, `customers.read_pii`, `customers.export`, `insights.read`, `assistant.use`, `storefronts.manage`, `api_keys.manage`, `webhooks.manage`, `team.manage`, `settings.store`, `settings.billing`, `settings.payments`.

**System roles** exist on every plan:
- **Owner**: everything.
- **Manager**: everything except billing, payments, keys and ownership.
- **Packer**: read and fulfil orders, read stock.
- **Accountant**: orders, insights and customers, read only.
- **Support**: orders, customers including contact details, and cancel.

**Custom roles** are the paid feature `team.custom_roles`. Plans limit **seats**, not whether roles exist.

**PII masking happens on the server.** Without `customers.read_pii`, phones come back as `+91 98•••••210` and street lines are hidden.

**Super-admin impersonation ("open console as support"):**
- Requires a reason of at least 20 characters.
- Read-only by default, write needs a fresh TOTP, and it expires in 60 minutes or less.
- Uses the normal app role, so RLS still applies.
- Can never touch billing, keys or team.
- The console shows a persistent banner.
- Logged in both our audit log and the brand's.
- The tenant owner is emailed.

---

## 7. Plans, features and limits (entitlements)

**Concepts:**
- **Feature**: an on/off capability, such as `ai.assistant`. It can require a parent feature: `inventory.multi_location` requires `inventory`.
- **Plan**: data. A named set of features plus limit values. Custom plans for one brand are allowed.
- **Override**: a per-tenant grant or revoke of a feature, or a changed limit. It records a reason, who granted it, and an optional expiry such as "trial of AI until 31 Dec".
- **Limit**: either a *count* (staff seats, storefronts, locations, webhook endpoints) or *metered* per month (AI questions, OTP messages).

**Effective access** = plan features + grants − revokes − features whose parent is missing. Limits = plan limits replaced by overrides.

The subscription status sets the **mode**:

| Status | Mode |
|---|---|
| `trialing`, `active` | full |
| `past_due` | full until the grace period ends, then read-only |
| `read_only`, `canceled` | read-only |
| `suspended` | blocked |

**Tables** (`entitlements` schema):

| Table | Holds |
|---|---|
| `features` | synced from Go code at boot |
| `limit_defs` | limit definitions |
| `plans` | plan names and prices |
| `plan_features` | which features each plan has |
| `plan_limits` | limit values per plan |
| `tenant_subscriptions` | plan, status, trial end, grace period |
| `tenant_feature_overrides` | per-tenant grants and revokes |
| `tenant_limit_overrides` | per-tenant limit changes |
| `usage_counters` | metered usage per tenant and period |
| `tenant_versions` | cache version per tenant |

**Enforcement** happens everywhere a feature can be reached:

| Where | How |
|---|---|
| Console routes | `Need()` |
| Services | `ent.Require()`, so background jobs can't slip past |
| Event subscribers | each declares the feature it needs |
| Storefront API | same check |

On the storefront, a shopper only ever sees `feature_not_enabled`, never plan or price details. Brand sites read `GET /storefront/v1/config` to know which features are on.

**Never block checkout or orders because of a limit.** An order limit is soft: we record the overage and are notified.

**Caching.** Entitlements are resolved once per request and cached in-process for 60 seconds, or until the next override expiry if sooner. A change evicts the entry immediately. Once there are several servers, Postgres `LISTEN/NOTIFY` broadcasts evictions.

**Downgrades never delete data.** Locked features keep their data, and re-enabling restores it. A brand over a count limit keeps what it has but cannot add more. Data export is always allowed.

**Starting plans** (prices are placeholders, a business decision for you):

| Plan | Adds |
|---|---|
| Starter | orders, catalog, inventory, customers, storefront API, 2 seats, 1 storefront |
| Growth | + insights reports, AI assistant (with monthly question quota), webhooks, 10 seats, 3 storefronts |
| Pro | + custom roles, marketplaces, multiple locations, AI search, 50 seats |

---

## 8. Super-admin panel (your control room)

Separate app `apps/admin` on `admin.myntup.com`, sharing `packages/ui`. It has a visibly different dark espresso sidebar, so you always know you're in the internal tool. Brand browsers never download it.

| Screen | What you do there |
|---|---|
| Tenants | See every brand: plan, status, number of overrides, 30-day orders and GMV, live storefront, failing webhooks, last active. **New tenant.** |
| Tenant detail → Features & limits | A table showing each feature's plan default, an **Inherit / On / Off** override, the effective value and an optional expiry. Limits are number inputs. Changes are staged, then **Review N changes** shows a before→after diff and requires a reason before saving. |
| Tenant detail → others | Overview, Users, Developers (read-only), Billing, Activity. **Open console as support.** |
| Requests | Upgrade and access requests sent by brands from their console. |
| Plans & features | Edit the plan catalog. Feature keys come from code. |
| Audit log | Every change: who, what, before→after, reason, time, IP. Immutable. |

API: `/admin/v1/...`. Every change requires a `reason` and writes an audit row **in the same transaction**. Tenant creation is idempotent via an `Idempotency-Key` header.

**Tenant lifecycle:** `provisioning → setup → live → suspended → pending_deletion (30 days, restorable) → deleted`.

When a brand is created:
- One transaction creates the tenant, its subscription or trial, the owner's invite, an audit row and a `tenant.created` event.
- Each module's `Provision()` then adds its defaults: inventory gets a default location, storefront gets a development key, tenant gets INR and IST settings.

---

## 9. Frontend architecture

**Stack:** React 19, Vite 7, TypeScript strict, React Router 7, TanStack Query 5, Tailwind CSS 4 using our tokens only (the default palette is removed), Radix primitives, Recharts, Phosphor icons, MSW mocks, Vitest.

**Data flow:**
- Pages use hooks built on TanStack Query.
- The hooks call `api()` in `src/api/client.ts`, the only place that does HTTP.
- In development those calls go to MSW mocks. With `VITE_USE_MOCKS=false` they go to the Go backend. No page changes.

**Session payload** (`GET /api/v1/session`) drives the whole UI:

```ts
interface Session {
  user: { id; name; email; mfaEnabled };
  tenant: { id; name; slug; status: "setup" | "live" | "suspended" };
  access: {
    plan: { id: string; name: string };
    status: "trialing" | "active" | "past_due" | "read_only";
    features: FeatureKey[];
    limits: Partial<Record<LimitKey, { max: number | null; used: number; period: "none" | "month" }>>;
  };
  role: { key: string; name: string };
  permissions: Permission[];
  memberships: { tenantId; tenantName; roleName }[];      // tenant switcher
  impersonation: null | { by: string; mode: "read_only" | "write"; expiresAt: string };
}
```

**Hooks:**
- `useHasFeature(key)`: did the brand buy it?
- `useCan(permission)`: may this user do it?
- `useLimit(key)`: for example "2 of 3 storefronts".
- `useAccessMode()`: for the read-only banner.

On the errors `feature_not_in_plan`, `limit_reached` and `tenant_read_only`, the console refetches the session so it reflects changes you make in super-admin.

**What gets shown, hidden or locked:**

| Situation | UI |
|---|---|
| Plan doesn't include it, but it can be bought | Shown in nav with a small "Growth" tag. Page shows a preview, one-line value, price, and **Request upgrade** (owner) or **Ask the owner** (others). Never inside working screens like order detail. |
| User's role can't use it | Hidden from nav. Action buttons hidden, or disabled with "Ask an owner" when the object is visible. |
| Turned off by override, or not launched | Hidden. |
| At a limit | A meter where the limit applies; the Add button is disabled with the reason and an upgrade link. |

**Console navigation:**
- Home
- Orders (To confirm COD, To pack, To ship, In transit, NDR, RTO, Returns, Cancelled)
- Products
- Inventory
- Customers
- Insights
- Ask
- Marketplaces (Pro)
- Developers (storefronts, API keys, webhooks)
- Settings (brand and GST, payments and COD rules, shipping, team, plan and billing, audit log)

**Order model changes for India:**
- Statuses add `out_for_delivery`, `ndr`, `rto`.
- Payment status adds `voided`.
- Orders gain `codVerification`, `courier`, `awb` and `isTest`.
- **RTO rate** replaces return rate on the dashboard.

**Design system changes from the UX review:**
- Buttons get an 8px radius; pills are kept only for status badges.
- Cards get a border and no shadow; shadows are only for popovers.
- KPIs move into one strip divided by hairlines.
- Table rows: 44px by default, with a 36px compact mode.
- Contrast fixes:
  - ok `#336B42`
  - warn `#855711`
  - sage text `#5A6B53`
  - clay is used only for chart fills
  - input borders `#9A8A7A`
- No greeting, no ✦ sparkle, no typewriter AI animation.
- **Dark mode tokens stay, but there is no toggle in v1.**

**AI assistant design.** The LLM **never writes raw SQL against production**.
- It calls a fixed set of analytics tools (sales by period, city or category, top products, stock risk, COD share, repeat customers).
- Those tools run as parameterised queries inside `InTenantTx`, on the read-only app role.
- Every answer shows "How this was calculated", and metered `ai_questions` cap the cost per brand.

---

## 10. Hosting and cost (spend nothing until a brand pays)

| Stage | Setup | Approx. monthly cost |
|---|---|---|
| **0 · Building (now)** | Everything on your laptop: `docker compose up` runs Postgres; the console runs on mock data. Show demos from your laptop or a free static host (Cloudflare Pages) with mocks on. | **₹0** |
| **1 · First brands** | One small Linux server in India (AWS Lightsail Mumbai, about $5–12 per month; 2 GB RAM recommended) running Docker: Caddy (automatic HTTPS), the Go binary (API and worker), Postgres. Nightly `pg_dump` plus WAL backups to Cloudflare R2. Cloudflare free in front for DNS, CDN, TLS, WAF, Turnstile, and Access on the admin panel. Images on R2 (10 GB free, no egress fees). Email via Amazon SES or Resend free tier. Errors in Sentry free tier. CI on GitHub Actions free tier. | **≈ ₹500–1,000** plus the domain (≈ ₹1,000 per year) and WhatsApp/SMS OTPs (paid per message) |
| **2 · Growing** | Move Postgres to Amazon RDS (Mumbai) with automated backups, using `pg_dump`/restore and a connection-string change. Run 2+ API instances behind a load balancer; the Go binary is stateless, so nothing changes. | Grows with revenue |
| **3 · Scale** | RDS read replica for reports, then ClickHouse for analytics fed from the outbox/events table; queue (SQS/NATS) behind the outbox; an enterprise brand can get a dedicated database (every row already carries `tenant_id`). | Grows with revenue |

**Why nothing has to be rewritten between stages:**
- Standard Postgres, a Docker image and env-var config.
- Stateless API.
- Analytics behind an interface.
- Events behind an outbox.
- Object storage behind an S3-compatible client.

Each step up is a configuration or infrastructure change, not a code change.

Check provider prices when you sign up; they change. New AWS accounts usually get free credits.

---

## 11. Build plan

| Phase | Scope | Result |
|---|---|---|
| **1a** · Console foundation (mock API) | Apply bug-hunt fixes and the contract changes in this document. Move `ui/` to `packages/ui` with the design-system fixes. App shell with feature/permission/limit-aware navigation. Home, Orders list + detail (COD, NDR, RTO, GST breakup), Ask (with "How this was calculated"), locked-feature page, Developers (storefronts, keys, "waiting for first request"). | Demo-ready brand console |
| **1b** · Super-admin (mock API) | `apps/admin`: tenants list, tenant detail **Features & limits** with staged changes and reasons, audit list, impersonation banner in the console. | Demo moment: turn on "Ask" for a brand, refresh, and it appears |
| **1c** · Rest of console | Inventory, Insights (3 reports), setup checklist, Plan & billing with meters, Team (system roles) | Complete v1 UI |
| **2** · Backend foundation | Go skeleton, docker-compose Postgres, migrations and DB roles, `InTenantTx` + RLS + leak tests, identity (login, sessions, TOTP, invites), tenant, entitlements, audit, `/admin/v1`. The console and admin switch from mocks to the real API for these. | Real logins and real per-tenant control |
| **3** · Commerce core | Catalog, inventory, orders, storefront API (keys, CORS, carts, checkout, OTP), Razorpay, outbox events, webhooks | A brand site can sell |
| **4** · Intelligence and launch | Analytics queries, AI assistant with tools, shipping integration (aggregator API), production deploy (Stage 1 hosting) | First paying brand |

Each phase ends with tests passing, a short demo, and your sign-off before the next one starts.

---

## 12. Bug-hunt findings to fix first (Phase 1a)

The scaffold type-checks; formatting tests pass 10/10. To fix:

- **Session error screen**: a failed background refetch replaces the app with an error page. Only show it when there is no data at all.
- **Mock order timelines**: events can be out of order or in the future. Generate monotonic timestamps capped at now.
- **Revenue definitions**: one shared definition (exclude cancelled and RTO/returned) used by every metric, including the AOV denominator. Average order value rounded to integer paise.
- **Low-stock task count** must match the inventory filter it links to.
- **Assistant matching**: regexes like `cod` matching "code" and `low` matching "slowest"; city aliases (Delhi, Bangalore, Bombay); say clearly when a filter wasn't applied.
- **Partial-day comparisons**: today's order count was reduced twice, and the previous-period chart used different windows from the KPIs.
- **Returns and RTO**: measured by return-event date, not order date.
- **Input validation**: page and pageSize validated and clamped.
- **Tests**: `vitest globals` aligned with the TypeScript config.
- **Money formatting**: ₹99,950 must show as ₹1L, not ₹100K; negative amounts put the sign first.
- **Pagination**: clamped when filters shrink the results.
- **Customer segments**: lapsed one-time buyers count as at risk.
- **Accessibility**: focus ring on inputs, `role="status"` for loading, links inside table rows, `scope="col"`, icons `aria-hidden`.

---

## 13. Decisions needed from you

1. **Approve this architecture**, or tell me what to change.
2. **Domain**: do you own `myntup.com` or similar? It's needed for `console.`, `admin.` and `api.` subdomains.
3. **Shopper OTP**: WhatsApp first (needs Meta Business verification) or SMS first (needs DLT registration)?
4. **Payment gateway**: Razorpay (each brand connects its own account)?
5. **Server for Stage 1**: AWS Lightsail Mumbai (recommended: India latency, and the move to RDS later stays inside AWS)?
6. **Plan prices**: placeholders for now. Fine?
