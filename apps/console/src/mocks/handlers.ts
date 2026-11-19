/**
 * Mock API routes. They behave like the Go backend will, including the
 * gatekeeping order every real route follows:
 *
 *   1. entitlement  — is the feature in this tenant's plan?   → 403 feature_not_in_plan
 *   2. permission   — may this staff member do it?            → 403 forbidden
 *   3. resource     — does it exist (for this tenant)?        → 404 not_found
 *
 * The UI hides and locks things too, but that is only for comfort. The
 * server check is the real one, so the mock does it as well.
 */
import { delay, http, HttpResponse } from "msw";
import type {
  ApiErrorBody,
  ApiErrorCode,
  ApiScope,
  CustomerSegment,
  DevelopersOverview,
  FeatureKey,
  InventoryFilter,
  KeyEnvironment,
  Order,
  OrderAction,
  OrderStatusFilter,
  Permission,
  ProductStatus,
  RangeKey,
} from "@myntup/api-types";
import * as db from "./db";

const API = "*/api/v1";

function fail(status: number, code: ApiErrorCode, message: string, extra: Partial<ApiErrorBody["error"]> = {}) {
  return HttpResponse.json<ApiErrorBody>({ error: { code, message, ...extra } }, { status });
}

function cheapestPlanWith(feature: FeatureKey) {
  const plan = db.plans.find((p) => p.isPublic && p.features.includes(feature));
  return plan ? { id: plan.id, name: plan.name } : null;
}

/** Returns an error response when the caller may not proceed, otherwise null. */
function guard(feature: FeatureKey | null, permission: Permission | null) {
  if (feature && !db.hasFeature(feature)) {
    return fail(403, "feature_not_in_plan", "This feature isn’t included in your plan.", {
      feature,
      requiredPlan: cheapestPlanWith(feature),
    });
  }
  if (permission && !db.can(permission)) {
    return fail(403, "forbidden", "Your role doesn’t allow this. Ask the store owner for access.", { permission });
  }
  return null;
}

/* --------------------------- query parsing --------------------------- */

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T | undefined {
  if (value === null || value === "") return fallback;
  return (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

function pageParams(url: URL) {
  const page = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  const pageSize = Number.parseInt(url.searchParams.get("pageSize") ?? "25", 10);
  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? Math.min(pageSize, 100) : 25,
  };
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

const bad = (message: string) => fail(400, "validation_failed", message);

/* ------------------------------ masking ------------------------------ */

/** Without customers.read_pii, phone and email are masked by the server, not hidden by CSS. */
const maskPhone = (p: string) => p.replace(/\d(?=(?:\D*\d){4})/g, "•");
const maskEmail = (e: string) => e.replace(/^(.)[^@]*/, "$1•••");

function maskOrder(o: Order): Order {
  if (db.can("customers.read_pii")) return o;
  return {
    ...o,
    customer: { ...o.customer, email: maskEmail(o.customer.email), phone: maskPhone(o.customer.phone) },
    shippingAddress: { ...o.shippingAddress, phone: maskPhone(o.shippingAddress.phone), line1: "Hidden for your role" },
  };
}

/* ------------------------------ routes ------------------------------ */

const RANGES: RangeKey[] = ["7d", "30d", "90d"];
const ORDER_STATUSES = db.ORDER_FILTER_KEYS;
const PRODUCT_STATUSES: (ProductStatus | "all")[] = ["all", "active", "draft", "archived"];
const INVENTORY_FILTERS: InventoryFilter[] = ["attention", "out", "all"];
const SEGMENTS: (CustomerSegment | "all")[] = ["all", "new", "repeat", "loyal", "at_risk"];
const ACTIONS: { action: OrderAction; permission: Permission }[] = [
  { action: "confirm_cod", permission: "orders.fulfill" },
  { action: "pack", permission: "orders.fulfill" },
  { action: "ship", permission: "orders.fulfill" },
  { action: "cancel", permission: "orders.cancel" },
];
const API_SCOPES: ApiScope[] = [
  "orders:read",
  "orders:write",
  "catalog:read",
  "catalog:write",
  "inventory:write",
  "customers:read",
];

export const handlers = [
  // Every request takes a moment, like a real network, so loading states get exercised.
  http.all(`${API}/*`, async () => {
    await delay(import.meta.env.MODE === "test" ? 0 : 180 + Math.random() * 220);
  }),

  http.get(`${API}/session`, () => HttpResponse.json(db.session())),

  http.get(`${API}/plans`, () => HttpResponse.json(db.plans.filter((p) => p.isPublic))),

  http.post(`${API}/upgrade-requests`, async ({ request }) => {
    const denied = guard(null, "settings.billing");
    if (denied) return denied;
    const body = await readJson<{ feature?: FeatureKey; planId?: string }>(request);
    if (!body) return bad("Send a JSON body.");
    db.requestUpgrade(body.feature ?? null, body.planId ?? null);
    return new HttpResponse(null, { status: 204 });
  }),

  // Demo-only: lets the sample store switch plan and role to show how the console adapts.
  http.post(`${API}/demo`, async ({ request }) => {
    const body = await readJson<{ planId?: string; roleKey?: string }>(request);
    if (!body) return bad("Send a JSON body.");
    db.setDemo(body);
    try {
      localStorage.setItem("myntup.demo", JSON.stringify({ ...readDemo(), ...body }));
    } catch {
      /* storage unavailable: the switch still lasts until reload */
    }
    return HttpResponse.json(db.session());
  }),

  http.get(`${API}/home`, ({ request }) => {
    const range = oneOf(new URL(request.url).searchParams.get("range"), RANGES, "30d");
    if (!range) return bad("range must be 7d, 30d or 90d.");
    return HttpResponse.json(db.homeSummary(range));
  }),

  http.get(`${API}/orders`, ({ request }) => {
    const denied = guard("orders", "orders.read");
    if (denied) return denied;
    const url = new URL(request.url);
    const status = oneOf<OrderStatusFilter>(url.searchParams.get("status"), ORDER_STATUSES, "all");
    if (!status) return bad("Unknown order status filter.");
    return HttpResponse.json(
      db.listOrders({
        status,
        search: url.searchParams.get("search") ?? "",
        includeTest: url.searchParams.get("includeTest") === "true",
        ...pageParams(url),
      }),
    );
  }),

  http.get(`${API}/orders/:id`, ({ params }) => {
    const denied = guard("orders", "orders.read");
    if (denied) return denied;
    const order = db.getOrder(String(params.id));
    return order ? HttpResponse.json(maskOrder(order)) : fail(404, "not_found", "We couldn’t find that order.");
  }),

  http.post(`${API}/orders/:id/actions`, async ({ params, request }) => {
    const body = await readJson<{ action?: OrderAction }>(request);
    const rule = ACTIONS.find((a) => a.action === body?.action);
    if (!rule) return bad("Unknown action.");
    const denied = guard("orders", rule.permission);
    if (denied) return denied;
    const result = db.orderAction(String(params.id), rule.action, db.session().user.name.split(" ")[0]!);
    if ("error" in result) return fail(result.status, result.status === 404 ? "not_found" : "validation_failed", result.error);
    return HttpResponse.json(maskOrder(result));
  }),

  http.get(`${API}/products`, ({ request }) => {
    const denied = guard("catalog", "products.read");
    if (denied) return denied;
    const url = new URL(request.url);
    const status = oneOf(url.searchParams.get("status"), PRODUCT_STATUSES, "all");
    if (!status) return bad("Unknown product status.");
    return HttpResponse.json(db.listProducts({ status, search: url.searchParams.get("search") ?? "", ...pageParams(url) }));
  }),

  http.get(`${API}/inventory`, ({ request }) => {
    const denied = guard("inventory", "inventory.read");
    if (denied) return denied;
    const url = new URL(request.url);
    const filter = oneOf(url.searchParams.get("filter"), INVENTORY_FILTERS, "attention");
    if (!filter) return bad("Unknown inventory filter.");
    return HttpResponse.json(db.listInventory({ filter, search: url.searchParams.get("search") ?? "", ...pageParams(url) }));
  }),

  http.get(`${API}/customers`, ({ request }) => {
    const denied = guard("customers", "customers.read");
    if (denied) return denied;
    const url = new URL(request.url);
    const segment = oneOf(url.searchParams.get("segment"), SEGMENTS, "all");
    if (!segment) return bad("Unknown customer segment.");
    const list = db.listCustomers({ segment, search: url.searchParams.get("search") ?? "", ...pageParams(url) });
    if (!db.can("customers.read_pii")) {
      list.items = list.items.map((c) => ({ ...c, email: maskEmail(c.email), phone: maskPhone(c.phone) }));
    }
    return HttpResponse.json(list);
  }),

  http.get(`${API}/insights`, ({ request }) => {
    const denied = guard("insights.reports", "insights.read");
    if (denied) return denied;
    const range = oneOf(new URL(request.url).searchParams.get("range"), RANGES, "30d");
    if (!range) return bad("range must be 7d, 30d or 90d.");
    return HttpResponse.json(db.insights(range));
  }),

  http.post(`${API}/assistant/ask`, async ({ request }) => {
    const denied = guard("ai.assistant", "assistant.use");
    if (denied) return denied;
    const body = await readJson<{ question?: string }>(request);
    const question = body?.question?.trim() ?? "";
    if (question.length < 3) return bad("Type a question first.");
    if (question.length > 500) return bad("Keep questions under 500 characters.");
    await delay(import.meta.env.MODE === "test" ? 0 : 500);
    const answer = db.ask(question);
    if ("error" in answer) {
      const usage = db.limit("ai_questions");
      return fail(429, "limit_reached", "You’ve used all of this month’s questions.", {
        limit: "ai_questions",
        used: usage.used,
        max: usage.max ?? undefined,
      });
    }
    return HttpResponse.json(answer);
  }),

  http.get(`${API}/developers`, () => {
    const denied = guard("storefront.api", "storefronts.manage");
    if (denied) return denied;
    const body: DevelopersOverview = {
      storefronts: db.storefronts,
      apiKeys: db.can("api_keys.manage") ? db.apiKeys : [],
      webhooks: db.hasFeature("webhooks") && db.can("webhooks.manage") ? db.webhooks : null,
    };
    return HttpResponse.json(body);
  }),

  http.post(`${API}/api-keys`, async ({ request }) => {
    const denied = guard("storefront.api", "api_keys.manage");
    if (denied) return denied;
    const body = await readJson<{ name?: string; scopes?: ApiScope[]; environment?: KeyEnvironment }>(request);
    const name = body?.name?.trim() ?? "";
    const scopes = body?.scopes ?? [];
    if (!name || name.length > 60) return bad("Give the key a name (up to 60 characters).");
    if (scopes.length === 0 || scopes.some((s) => !API_SCOPES.includes(s))) return bad("Pick at least one valid permission.");
    if (body?.environment !== "live" && body?.environment !== "test") return bad("Pick live or test.");
    return HttpResponse.json(db.createApiKey(name, scopes, body.environment), { status: 201 });
  }),

  http.delete(`${API}/api-keys/:id`, ({ params }) => {
    const denied = guard("storefront.api", "api_keys.manage");
    if (denied) return denied;
    return db.revokeApiKey(String(params.id))
      ? new HttpResponse(null, { status: 204 })
      : fail(404, "not_found", "That key no longer exists.");
  }),

  http.all(`${API}/*`, () => fail(404, "not_found", "No such endpoint.")),
];

function readDemo(): { planId?: string; roleKey?: string } {
  try {
    return JSON.parse(localStorage.getItem("myntup.demo") ?? "{}") as { planId?: string; roleKey?: string };
  } catch {
    return {};
  }
}

/** Restores the plan/role picked in the demo switcher before the app's first request. */
export function restoreDemo() {
  db.setDemo(readDemo());
}
