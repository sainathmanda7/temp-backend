/**
 * myntup console API contract (v1) — the draft of backend/api/openapi.yaml.
 *
 * The Go backend returns exactly these shapes under console.myntup.com/api/v1.
 * The console's in-browser mocks return them too, so switching from mocks to
 * the real backend changes no page code. Once the OpenAPI spec exists, this
 * file is generated from it instead of written by hand.
 *
 * Conventions
 *  - Money is an integer number of paise (₹1 = 100 paise). Never floats.
 *  - Timestamps are ISO-8601 UTC strings; the console shows them in IST.
 *  - IDs are opaque strings. Human numbers (LH-10241) are separate fields.
 *  - A resource in another tenant is reported as 404, never 403.
 */

export type ID = string;
export type Paise = number;
export type ISODateTime = string;
export type ISODate = string; // YYYY-MM-DD in IST

/* ================================================================== */
/* Access: features, limits, permissions                              */
/* ================================================================== */

/** Sellable capabilities. Keys are permanent: deprecate, never rename. */
export type FeatureKey =
  | "orders"
  | "catalog"
  | "inventory"
  | "customers"
  | "storefront.api"
  | "insights.reports"
  | "ai.assistant"
  | "ai.search"
  | "webhooks"
  | "team.custom_roles"
  | "channels.marketplaces"
  | "inventory.multi_location";

export type LimitKey = "staff_seats" | "storefronts" | "locations" | "ai_questions";

/** What a user may do inside a tenant. Roles are bundles of these. */
export type Permission =
  | "orders.read"
  | "orders.fulfill"
  | "orders.cancel"
  | "orders.refund"
  | "products.read"
  | "products.write"
  | "inventory.read"
  | "inventory.adjust"
  | "customers.read"
  | "customers.read_pii"
  | "customers.export"
  | "insights.read"
  | "assistant.use"
  | "storefronts.manage"
  | "api_keys.manage"
  | "webhooks.manage"
  | "team.manage"
  | "settings.store"
  | "settings.billing"
  | "settings.payments";

/** Plans are data (custom plans exist), so the ID is an open string. */
export type PlanId = string;

export interface PlanSummary {
  id: PlanId;
  name: string;
}

export interface Plan extends PlanSummary {
  pricePerMonth: Paise;
  tagline: string;
  isPublic: boolean;
  features: FeatureKey[];
  /** null = unlimited */
  limits: Record<LimitKey, number | null>;
}

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "read_only";

export interface LimitUsage {
  max: number | null;
  used: number;
  period: "none" | "month";
}

/** Effective access for the active tenant, computed by the backend. */
export interface Access {
  plan: PlanSummary;
  status: SubscriptionStatus;
  trialEndsAt: ISODateTime | null;
  graceUntil: ISODateTime | null;
  /** Effective features = plan + grants − revokes. */
  features: FeatureKey[];
  limits: Partial<Record<LimitKey, LimitUsage>>;
}

/* ================================================================== */
/* Session                                                            */
/* ================================================================== */

export type TenantStatus = "setup" | "live" | "suspended";

export interface Tenant {
  id: ID;
  name: string;
  slug: string;
  status: TenantStatus;
  ownerName: string;
  /** GST state of the brand; decides CGST+SGST vs IGST on orders. */
  state: string;
  currency: "INR";
  timezone: "Asia/Kolkata";
}

export interface User {
  id: ID;
  name: string;
  email: string;
  mfaEnabled: boolean;
}

export interface Role {
  key: string;
  name: string;
}

export interface Membership {
  tenantId: ID;
  tenantName: string;
  roleName: string;
}

export interface Impersonation {
  by: string;
  mode: "read_only" | "write";
  reason: string;
  expiresAt: ISODateTime;
}

export interface Session {
  user: User;
  tenant: Tenant;
  access: Access;
  role: Role;
  permissions: Permission[];
  memberships: Membership[];
  impersonation: Impersonation | null;
}

/* ================================================================== */
/* Lists                                                              */
/* ================================================================== */

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type RangeKey = "7d" | "30d" | "90d";

/* ================================================================== */
/* Orders                                                             */
/* ================================================================== */

export type PaymentMethod = "upi" | "card" | "netbanking" | "cod";

/** voided = a COD order that never collected money (cancelled or RTO). */
export type PaymentStatus = "paid" | "pending" | "refunded" | "voided" | "failed";

/**
 * Where the parcel is. NDR = a delivery attempt failed; RTO = the parcel is
 * returning to the brand without being delivered (shipping paid twice).
 * A return is different: delivered first, then sent back for a refund.
 */
export type FulfillmentStatus =
  "unfulfilled" | "packed" | "shipped" | "out_for_delivery" | "ndr" | "delivered" | "rto" | "returned" | "cancelled";

export type CodVerification = "not_required" | "pending" | "confirmed";

export type OrderStatusFilter =
  "all" | "to_confirm" | "to_pack" | "to_ship" | "in_transit" | "ndr" | "delivered" | "rto" | "returns" | "cancelled";

export type OrderCounts = Record<OrderStatusFilter, number>;

export interface Address {
  name: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
}

export interface OrderLine {
  productId: ID;
  variantId: ID;
  title: string;
  variantTitle: string | null;
  sku: string;
  hsn: string;
  gstRate: number; // percent, e.g. 5
  quantity: number;
  unitPrice: Paise;
  total: Paise;
  swatch: string;
}

export type OrderEventKind =
  | "placed"
  | "confirmed"
  | "paid"
  | "packed"
  | "shipped"
  | "out_for_delivery"
  | "ndr"
  | "delivered"
  | "rto"
  | "returned"
  | "refunded"
  | "cancelled"
  | "note";

export interface OrderEvent {
  at: ISODateTime;
  kind: OrderEventKind;
  message: string;
}

export interface OrderListItem {
  id: ID;
  number: string;
  placedAt: ISODateTime;
  customerName: string;
  city: string;
  pincode: string;
  itemCount: number;
  total: Paise;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  codVerification: CodVerification;
  courier: string | null;
  awb: string | null;
  storefrontName: string;
  isTest: boolean;
}

/** Prices in India are tax-inclusive; this shows the GST inside them. */
export interface TaxBreakup {
  taxableValue: Paise;
  cgst: Paise;
  sgst: Paise;
  igst: Paise;
}

export interface Order extends OrderListItem {
  customer: { id: ID; name: string; email: string; phone: string; ordersCount: number; rtoCount: number };
  shippingAddress: Address;
  lines: OrderLine[];
  subtotal: Paise;
  discount: Paise;
  couponCode: string | null;
  shipping: Paise;
  tax: TaxBreakup;
  ndr: { reason: string; attempts: number } | null;
  events: OrderEvent[];
}

export type OrderAction = "confirm_cod" | "pack" | "ship" | "cancel";

/* ================================================================== */
/* Catalog, inventory, customers                                      */
/* ================================================================== */

export type ProductStatus = "active" | "draft" | "archived";

export interface Variant {
  id: ID;
  title: string;
  sku: string;
  price: Paise;
  available: number;
}

export interface Product {
  id: ID;
  title: string;
  handle: string;
  category: string;
  status: ProductStatus;
  price: Paise;
  compareAtPrice: Paise | null;
  variants: Variant[];
  available: number;
  unitsSold30d: number;
  swatch: string;
  updatedAt: ISODateTime;
}

export type InventoryFilter = "attention" | "out" | "all";

export interface InventoryItem {
  variantId: ID;
  productId: ID;
  productTitle: string;
  variantTitle: string | null;
  sku: string;
  location: string;
  onHand: number;
  reserved: number;
  available: number;
  reorderPoint: number;
  avgDailySales: number;
  /** Days until stock runs out at the recent sales rate; null = not selling. */
  daysOfCover: number | null;
  swatch: string;
}

export type CustomerSegment = "new" | "repeat" | "loyal" | "at_risk";

export interface Customer {
  id: ID;
  name: string;
  email: string;
  phone: string;
  city: string;
  ordersCount: number;
  rtoCount: number;
  totalSpent: Paise;
  firstOrderAt: ISODateTime;
  lastOrderAt: ISODateTime;
  segment: CustomerSegment;
}

/* ================================================================== */
/* Home and insights                                                  */
/* ================================================================== */

export interface Metric {
  value: number;
  previous: number;
}

export interface DailyPoint {
  date: ISODate;
  sales: Paise;
  orders: number;
  previousSales: Paise;
}

export interface Task {
  id: string;
  kind: "to_confirm" | "to_pack" | "to_ship" | "ndr" | "low_stock" | "webhook_failing";
  count: number;
  label: string;
  href: string;
  tone: "warn" | "bad" | "info";
}

export interface TopProduct {
  productId: ID;
  title: string;
  units: number;
  revenue: Paise;
  swatch: string;
}

export interface HomeSales {
  /** Net sales: after discounts, excluding cancelled, RTO, returned and test orders. */
  netSales: Metric;
  orders: Metric;
  averageOrderValue: Metric;
  /** RTO events ÷ (deliveries + RTO events) in the period, in percent. */
  rtoRate: Metric;
  daily: DailyPoint[];
  topProducts: TopProduct[];
}

export interface HomeSummary {
  range: RangeKey;
  lastOrderAt: ISODateTime | null;
  /** Only work this person can act on (filtered by plan and role on the server). */
  tasks: Task[];
  /** Null when the person's role doesn't include insights.read: the numbers are never sent. */
  sales: HomeSales | null;
}

export interface Insights {
  range: RangeKey;
  netSales: Metric;
  orders: Metric;
  daily: DailyPoint[];
  byCity: { city: string; revenue: Paise; orders: number }[];
  byPaymentMethod: { method: PaymentMethod; revenue: Paise; orders: number }[];
  /** Product sales after discounts, excluding shipping. */
  byCategory: { category: string; revenue: Paise; units: number }[];
  repeatCustomerRate: Metric;
  codShare: Metric;
  rtoRate: Metric;
  newCustomers: Metric;
}

/* ================================================================== */
/* AI assistant                                                       */
/* ================================================================== */

export interface AssistantAnswer {
  id: ID;
  question: string;
  answer: string;
  table: { columns: string[]; rows: (string | number)[][] } | null;
  /** What the answer was based on, e.g. "Last 30 days", "City: Jaipur". */
  scope: string[];
  /** Parts of the question that could not be applied, said plainly. */
  caveats: string[];
  /** "How this was calculated" in plain language. */
  explanation: string;
  /** The parameterised query, for technical readers. */
  query: string | null;
  usage: LimitUsage;
}

/* ================================================================== */
/* Developers: storefronts, keys, webhooks                            */
/* ================================================================== */

export type KeyEnvironment = "live" | "test";

export interface Storefront {
  id: ID;
  name: string;
  domain: string;
  kind: "web" | "mobile_app";
  environment: KeyEnvironment;
  publishableKey: string;
  allowedOrigins: string[];
  requests24h: number;
  lastRequestAt: ISODateTime | null;
  createdAt: ISODateTime;
}

export type ApiScope = "orders:read" | "orders:write" | "catalog:read" | "catalog:write" | "inventory:write" | "customers:read";

export interface ApiKey {
  id: ID;
  name: string;
  /** Shown in lists, e.g. sk_live_4f2a9c1e. The rest of the secret is never shown again. */
  prefix: string;
  environment: KeyEnvironment;
  scopes: ApiScope[];
  createdAt: ISODateTime;
  lastUsedAt: ISODateTime | null;
}

export interface CreatedApiKey extends ApiKey {
  /** Returned exactly once, at creation. */
  secret: string;
}

export type WebhookEvent =
  | "order.placed"
  | "order.paid"
  | "order.shipped"
  | "order.delivered"
  | "order.cancelled"
  | "order.rto"
  | "inventory.low"
  | "customer.created";

export interface Webhook {
  id: ID;
  url: string;
  events: WebhookEvent[];
  status: "active" | "failing";
  lastDeliveryAt: ISODateTime | null;
  lastStatusCode: number | null;
}

/* ================================================================== */
/* Errors                                                             */
/* ================================================================== */

export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "feature_not_in_plan"
  | "limit_reached"
  | "tenant_read_only"
  | "tenant_suspended"
  | "tenant_changed"
  | "mfa_required"
  | "rate_limited"
  | "not_found"
  | "validation_failed"
  | "internal";

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    feature?: FeatureKey;
    /** Cheapest public plan that includes the feature; null if none. */
    requiredPlan?: PlanSummary | null;
    permission?: Permission;
    limit?: LimitKey;
    used?: number;
    max?: number;
  };
}

/* ------------------------------------------------------------------ */
/* List responses: a page of rows plus the counts for the filter tabs */
/* ------------------------------------------------------------------ */

export interface OrderList extends Page<OrderListItem> {
  counts: OrderCounts;
}

export interface ProductList extends Page<Product> {
  counts: Record<ProductStatus | "all", number>;
}

export interface InventoryList extends Page<InventoryItem> {
  counts: Record<InventoryFilter, number>;
  /** Across all active items, not just this page. */
  totals: { units: number; value: Paise };
}

export interface CustomerList extends Page<Customer> {
  counts: Record<CustomerSegment | "all", number>;
}

export interface DevelopersOverview {
  storefronts: Storefront[];
  apiKeys: ApiKey[];
  /** Null when the webhooks feature is not in the plan. */
  webhooks: Webhook[] | null;
}
