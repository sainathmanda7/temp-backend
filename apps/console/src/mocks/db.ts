/**
 * In-browser stand-in for the Go backend + Postgres.
 *
 * Generates ~180 days of believable history for one sample brand ("Loom House",
 * a handloom label in Jaipur) and answers the same questions the real API will.
 * The query functions are written like the SQL the backend will run (filter by
 * window → group → sum), so they double as a specification. Definitions that
 * matter (what counts as revenue, how RTO rate is measured) live here once.
 */
import type {
  Access,
  ApiKey,
  ApiScope,
  AssistantAnswer,
  CodVerification,
  CreatedApiKey,
  Customer,
  CustomerSegment,
  DailyPoint,
  FeatureKey,
  FulfillmentStatus,
  HomeSales,
  HomeSummary,
  Insights,
  InventoryFilter,
  InventoryItem,
  KeyEnvironment,
  LimitKey,
  Order,
  OrderAction,
  OrderCounts,
  OrderEvent,
  OrderEventKind,
  OrderLine,
  OrderListItem,
  OrderStatusFilter,
  Page,
  PaymentMethod,
  PaymentStatus,
  Permission,
  Plan,
  Product,
  ProductStatus,
  RangeKey,
  Session,
  Storefront,
  Task,
  TopProduct,
  Webhook,
} from "@myntup/api-types";
import { formatDaysLeft } from "@myntup/ui/format";
import { createRandom } from "./random";

const r = createRandom(20261119);

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const IST_OFFSET = 5.5 * HOUR;
const HISTORY_DAYS = 180;

export const NOW = Date.now();
const startOfIstDay = (ms: number) => Math.floor((ms + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
const istDate = (ms: number) => new Date(ms + IST_OFFSET).toISOString().slice(0, 10);
const iso = (ms: number) => new Date(ms).toISOString();
const rupees = (n: number) => Math.round(n * 100);
const money = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;

/* ================================================================== */
/* Plans, tenant, people                                              */
/* ================================================================== */

const BASE: FeatureKey[] = ["orders", "catalog", "inventory", "customers", "storefront.api"];
const GROWTH: FeatureKey[] = [...BASE, "insights.reports", "ai.assistant", "webhooks"];
const PRO: FeatureKey[] = [...GROWTH, "ai.search", "team.custom_roles", "channels.marketplaces", "inventory.multi_location"];

// Placeholder prices; real pricing is a business decision.
export const plans: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    pricePerMonth: rupees(2999),
    tagline: "Orders, products and stock for one brand.",
    isPublic: true,
    features: BASE,
    limits: { staff_seats: 2, storefronts: 1, locations: 1, ai_questions: 0 },
  },
  {
    id: "growth",
    name: "Growth",
    pricePerMonth: rupees(9999),
    tagline: "Reports and AI answers for brands finding their best sellers.",
    isPublic: true,
    features: GROWTH,
    limits: { staff_seats: 10, storefronts: 3, locations: 1, ai_questions: 200 },
  },
  {
    id: "pro",
    name: "Pro",
    pricePerMonth: rupees(24999),
    tagline: "Marketplaces, warehouses and AI search for brands at scale.",
    isPublic: true,
    features: PRO,
    limits: { staff_seats: 50, storefronts: 10, locations: 10, ai_questions: 1000 },
  },
];

const ALL_PERMISSIONS: Permission[] = [
  "orders.read",
  "orders.fulfill",
  "orders.cancel",
  "orders.refund",
  "products.read",
  "products.write",
  "inventory.read",
  "inventory.adjust",
  "customers.read",
  "customers.read_pii",
  "customers.export",
  "insights.read",
  "assistant.use",
  "storefronts.manage",
  "api_keys.manage",
  "webhooks.manage",
  "team.manage",
  "settings.store",
  "settings.billing",
  "settings.payments",
];

export const roles: { key: string; name: string; permissions: Permission[] }[] = [
  { key: "owner", name: "Owner", permissions: ALL_PERMISSIONS },
  {
    key: "manager",
    name: "Manager",
    permissions: ALL_PERMISSIONS.filter((p) => !["settings.billing", "settings.payments", "api_keys.manage"].includes(p)),
  },
  { key: "packer", name: "Packer", permissions: ["orders.read", "orders.fulfill", "inventory.read", "products.read"] },
  { key: "accountant", name: "Accountant", permissions: ["orders.read", "insights.read", "customers.read", "products.read"] },
  {
    key: "support",
    name: "Support",
    permissions: ["orders.read", "orders.cancel", "customers.read", "customers.read_pii", "products.read"],
  },
];

const state = {
  planId: "growth",
  roleKey: "owner",
  aiQuestionsUsed: 37,
  staffSeatsUsed: 4,
  upgradeRequests: [] as { feature: FeatureKey | null; planId: string | null; at: string }[],
};

export function setDemo(opts: { planId?: string; roleKey?: string }) {
  if (opts.planId && plans.some((p) => p.id === opts.planId)) state.planId = opts.planId;
  if (opts.roleKey && roles.some((x) => x.key === opts.roleKey)) state.roleKey = opts.roleKey;
}

function currentPlan() {
  return plans.find((p) => p.id === state.planId) ?? plans[1]!;
}
function currentRole() {
  return roles.find((x) => x.key === state.roleKey) ?? roles[0]!;
}

export function hasFeature(f: FeatureKey) {
  return currentPlan().features.includes(f);
}
export function can(p: Permission) {
  return currentRole().permissions.includes(p);
}
export function limit(key: LimitKey) {
  return access().limits[key]!;
}

function access(): Access {
  const plan = currentPlan();
  return {
    plan: { id: plan.id, name: plan.name },
    status: "active",
    trialEndsAt: null,
    graceUntil: null,
    features: [...plan.features],
    limits: {
      staff_seats: { max: plan.limits.staff_seats, used: state.staffSeatsUsed, period: "none" },
      storefronts: { max: plan.limits.storefronts, used: storefronts.length, period: "none" },
      locations: { max: plan.limits.locations, used: 1, period: "none" },
      ai_questions: { max: plan.limits.ai_questions, used: state.aiQuestionsUsed, period: "month" },
    },
  };
}

const BRAND_STATE = "Rajasthan";

export function session(): Session {
  const role = currentRole();
  return {
    user: { id: "usr_ananya", name: "Ananya Krishnan", email: "ananya@loomhouse.example", mfaEnabled: true },
    tenant: {
      id: "tnt_loomhouse",
      name: "Loom House",
      slug: "loom-house",
      status: "live",
      ownerName: "Ananya",
      state: BRAND_STATE,
      currency: "INR",
      timezone: "Asia/Kolkata",
    },
    access: access(),
    role: { key: role.key, name: role.name },
    permissions: [...role.permissions],
    memberships: [{ tenantId: "tnt_loomhouse", tenantName: "Loom House", roleName: role.name }],
    impersonation: null,
  };
}

export function requestUpgrade(feature: FeatureKey | null, planId: string | null) {
  state.upgradeRequests.push({ feature, planId, at: iso(Date.now()) });
}

/* ================================================================== */
/* Catalog                                                            */
/* ================================================================== */

interface ProductSeed {
  title: string;
  category: string;
  price: number;
  compareAt?: number;
  swatch: string;
  sized?: boolean;
  status?: ProductStatus;
  popularity: number;
  hsn: string;
  gst?: number;
}

const PRODUCT_SEEDS: ProductSeed[] = [
  {
    title: "Handloom linen kurta",
    category: "Kurtas",
    price: 2490,
    compareAt: 3100,
    swatch: "#b98a5e",
    sized: true,
    popularity: 3.2,
    hsn: "6211",
  },
  { title: "Indigo dabu kurta", category: "Kurtas", price: 2290, swatch: "#3f5873", sized: true, popularity: 1.8, hsn: "6211" },
  {
    title: "Chanderi straight kurta",
    category: "Kurtas",
    price: 3450,
    swatch: "#d4bd98",
    sized: true,
    popularity: 1.1,
    hsn: "6211",
  },
  {
    title: "Mangalgiri cotton kurta",
    category: "Kurtas",
    price: 1890,
    swatch: "#9c4a3c",
    sized: true,
    popularity: 1.5,
    hsn: "6211",
  },
  { title: "Kanjeevaram silk saree", category: "Sarees", price: 18900, swatch: "#7a2632", popularity: 0.35, hsn: "5007" },
  { title: "Cotton tant saree", category: "Sarees", price: 5200, swatch: "#c7a35a", popularity: 1.0, hsn: "5208" },
  {
    title: "Linen jamdani saree",
    category: "Sarees",
    price: 8900,
    compareAt: 9800,
    swatch: "#8e9a7c",
    popularity: 0.6,
    hsn: "5309",
  },
  { title: "Ikat cotton saree", category: "Sarees", price: 4600, swatch: "#5c3a5e", popularity: 0.8, hsn: "5208" },
  { title: "Kalamkari stole", category: "Stoles", price: 1350, swatch: "#a2623a", popularity: 1.3, hsn: "6214" },
  { title: "Undyed cotton stole", category: "Stoles", price: 1150, swatch: "#e2d6c3", popularity: 1.2, hsn: "6214" },
  { title: "Bandhani silk dupatta", category: "Stoles", price: 2650, swatch: "#b0353f", popularity: 0.9, hsn: "6214" },
  { title: "Indigo shirt", category: "Shirts", price: 1890, swatch: "#36507a", sized: true, popularity: 2.1, hsn: "6205" },
  {
    title: "Khadi mandarin shirt",
    category: "Shirts",
    price: 2190,
    swatch: "#d8cbb4",
    sized: true,
    popularity: 1.4,
    hsn: "6205",
  },
  { title: "Ajrakh print shirt", category: "Shirts", price: 2390, swatch: "#5e2e2a", sized: true, popularity: 1.0, hsn: "6205" },
  { title: "Hand-block bedcover", category: "Home", price: 3900, swatch: "#8f6b4a", popularity: 0.7, hsn: "6304" },
  { title: "Dhurrie floor rug", category: "Home", price: 6400, swatch: "#a67b5b", popularity: 0.4, hsn: "5702" },
  { title: "Kantha cushion cover", category: "Home", price: 990, swatch: "#c4703c", popularity: 1.3, hsn: "6304" },
  { title: "Hand-block tote", category: "Bags", price: 890, swatch: "#b48b65", popularity: 2.4, hsn: "4202" },
  { title: "Jute market bag", category: "Bags", price: 650, swatch: "#a88b5c", popularity: 1.1, hsn: "4202" },
  { title: "Leather-trim sling", category: "Bags", price: 2790, swatch: "#6b4429", popularity: 0.6, hsn: "4202", gst: 18 },
  {
    title: "Pashmina-blend shawl",
    category: "Stoles",
    price: 7800,
    swatch: "#9b8a7a",
    status: "draft",
    popularity: 0,
    hsn: "6214",
  },
  {
    title: "Summer mulmul kaftan",
    category: "Kurtas",
    price: 1990,
    swatch: "#e5c9a8",
    sized: true,
    status: "archived",
    popularity: 0,
    hsn: "6211",
  },
];

const SIZES = ["S", "M", "L", "XL"] as const;

export const products: Product[] = PRODUCT_SEEDS.map((seed, i) => {
  const n = String(i + 1).padStart(3, "0");
  const code = seed.title
    .split(/[\s-]+/)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  const base = `LH-${code}${n}`;
  const price = rupees(seed.price);
  const variants = seed.sized
    ? SIZES.map((size) => ({ id: `var_${n}_${size}`, title: size, sku: `${base}-${size}`, price, available: 0 }))
    : [{ id: `var_${n}`, title: "Default", sku: base, price, available: 0 }];
  return {
    id: `prd_${n}`,
    title: seed.title,
    handle: seed.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    category: seed.category,
    status: seed.status ?? "active",
    price,
    compareAtPrice: seed.compareAt ? rupees(seed.compareAt) : null,
    variants,
    available: 0,
    unitsSold30d: 0,
    swatch: seed.swatch,
    updatedAt: iso(NOW - r.int(1, 40) * DAY),
  };
});

const productById = new Map(products.map((p) => [p.id, p]));
const seedOf = (p: Product) => PRODUCT_SEEDS[products.indexOf(p)]!;
const sellable = products.filter((p) => p.status === "active");
const nextProduct = r.weightedSampler(
  sellable,
  sellable.map((p) => seedOf(p).popularity),
);

/* ================================================================== */
/* Customers                                                          */
/* ================================================================== */

const CITIES = [
  { city: "Bengaluru", state: "Karnataka", pin: "5600", weight: 18 },
  { city: "Mumbai", state: "Maharashtra", pin: "4000", weight: 16 },
  { city: "New Delhi", state: "Delhi", pin: "1100", weight: 14 },
  { city: "Pune", state: "Maharashtra", pin: "4110", weight: 9 },
  { city: "Hyderabad", state: "Telangana", pin: "5000", weight: 9 },
  { city: "Chennai", state: "Tamil Nadu", pin: "6000", weight: 8 },
  { city: "Kolkata", state: "West Bengal", pin: "7000", weight: 6 },
  { city: "Jaipur", state: "Rajasthan", pin: "3020", weight: 6 },
  { city: "Ahmedabad", state: "Gujarat", pin: "3800", weight: 5 },
  { city: "Kochi", state: "Kerala", pin: "6820", weight: 4 },
  { city: "Indore", state: "Madhya Pradesh", pin: "4520", weight: 3 },
  { city: "Lucknow", state: "Uttar Pradesh", pin: "2260", weight: 3 },
  { city: "Chandigarh", state: "Chandigarh", pin: "1600", weight: 2 },
  { city: "Mysuru", state: "Karnataka", pin: "5700", weight: 2 },
];
const nextCity = r.weightedSampler(
  CITIES,
  CITIES.map((c) => c.weight),
);

const FIRST = [
  "Aarav",
  "Aditi",
  "Arjun",
  "Diya",
  "Ishaan",
  "Kavya",
  "Meera",
  "Neha",
  "Nikhil",
  "Pooja",
  "Priya",
  "Rahul",
  "Riya",
  "Rohan",
  "Sanya",
  "Shreya",
  "Siddharth",
  "Sneha",
  "Tanvi",
  "Varun",
  "Vikram",
  "Zoya",
  "Farah",
  "Imran",
  "Lakshmi",
  "Harpreet",
  "Anjali",
  "Karthik",
  "Devika",
  "Joseph",
];
const LAST = [
  "Sharma",
  "Iyer",
  "Reddy",
  "Nair",
  "Menon",
  "Gupta",
  "Patel",
  "Shah",
  "Rao",
  "Kulkarni",
  "Banerjee",
  "Das",
  "Khan",
  "Singh",
  "Kapoor",
  "Joshi",
  "Pillai",
  "Mehta",
  "Chatterjee",
  "Fernandes",
  "Agarwal",
  "Bose",
];
const STREETS = [
  "2nd Main Road",
  "Lake View Colony",
  "Gandhi Nagar",
  "Church Street",
  "Civil Lines",
  "Model Town",
  "Shanti Nagar",
  "Old Market Road",
  "Station Road",
  "Park Avenue",
];

const customerSeeds = Array.from({ length: 9000 }, (_, i) => {
  const first = r.pick(FIRST);
  const last = r.pick(LAST);
  const c = nextCity();
  const name = `${first} ${last}`;
  const phone = `+91 98${r.int(100, 999)} ${r.int(10000, 99999)}`;
  return {
    id: `cus_${String(i + 1).padStart(4, "0")}`,
    name,
    email: `${first}.${last}${i}`.toLowerCase() + "@example.com",
    phone,
    address: {
      name,
      line1: `${r.int(1, 240)}, ${r.pick(STREETS)}`,
      city: c.city,
      state: c.state,
      pincode: `${c.pin}${String(r.int(1, 99)).padStart(2, "0")}`,
      phone,
    },
  };
});
// Most shoppers buy once; a small group comes back again and again.
const nextCustomer = r.weightedSampler(
  customerSeeds,
  customerSeeds.map(() => 1 + r.next() ** 14 * 5),
);

/* ================================================================== */
/* Orders: each order gets a planned timeline; status is read from it */
/* ================================================================== */

const COUPONS = [
  { code: "WELCOME10", pct: 10 },
  { code: "FESTIVE15", pct: 15 },
];
const COURIERS = ["Delhivery", "Blue Dart", "Ecom Express", "Shadowfax"];
const NDR_REASONS = [
  "Customer not reachable",
  "Address incomplete",
  "Customer asked to reschedule",
  "Customer refused COD payment",
];
const METHOD_LABEL: Record<PaymentMethod, string> = {
  upi: "UPI",
  card: "card",
  netbanking: "net banking",
  cod: "cash on delivery",
};
const nextMethod = r.weightedSampler<PaymentMethod>(["upi", "card", "netbanking", "cod"], [52, 18, 6, 24]);

const WEB = "Website";
const APP = "Mobile app";
const STAGING = "Staging site";

export const orders: Order[] = [];
let sequence = 10240;

const STATUS_BY_EVENT: Partial<Record<OrderEventKind, FulfillmentStatus>> = {
  packed: "packed",
  shipped: "shipped",
  out_for_delivery: "out_for_delivery",
  ndr: "ndr",
  delivered: "delivered",
  rto: "rto",
  returned: "returned",
  cancelled: "cancelled",
};

/**
 * Prices are GST-inclusive. Shipping is part of a composite supply, so it is
 * taxed at the rate of the principal item (the line worth the most).
 */
function taxFor(lines: OrderLine[], discountRatio: number, shipping: number, shipState: string) {
  let taxable = 0;
  let tax = 0;
  const principal = lines.reduce((a, b) => (b.total > a.total ? b : a), lines[0]!);
  const parts = [
    ...lines.map((l) => ({ gross: l.total * discountRatio, rate: l.gstRate })),
    { gross: shipping, rate: principal.gstRate },
  ];
  for (const { gross, rate } of parts) {
    const t = (gross * rate) / (100 + rate);
    tax += t;
    taxable += gross - t;
  }
  const total = Math.round(tax);
  const intra = shipState === BRAND_STATE;
  const half = Math.round(total / 2);
  return {
    taxableValue: Math.round(taxable),
    cgst: intra ? half : 0,
    sgst: intra ? total - half : 0,
    igst: intra ? 0 : total,
  };
}

function makeOrder(placed: number, opts: { test?: boolean } = {}): Order {
  const c = nextCustomer();
  const lineCount = r.chance(0.7) ? 1 : r.chance(0.75) ? 2 : 3;
  const lines: OrderLine[] = [];
  const used = new Set<string>();
  for (let i = 0; i < lineCount; i++) {
    const p = nextProduct();
    if (used.has(p.id)) continue;
    used.add(p.id);
    const v = r.pick(p.variants);
    const quantity = r.chance(0.9) ? 1 : 2;
    lines.push({
      productId: p.id,
      variantId: v.id,
      title: p.title,
      variantTitle: p.variants.length > 1 ? v.title : null,
      sku: v.sku,
      hsn: seedOf(p).hsn,
      gstRate: seedOf(p).gst ?? 5,
      quantity,
      unitPrice: v.price,
      total: v.price * quantity,
      swatch: p.swatch,
    });
  }

  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const coupon = r.chance(0.17) ? r.pick(COUPONS) : null;
  const discount = coupon ? Math.round((subtotal * coupon.pct) / 100 / 100) * 100 : 0;
  const shipping = subtotal - discount >= rupees(999) ? 0 : rupees(79);
  const total = subtotal - discount + shipping;
  const method = nextMethod();
  const cod = method === "cod";
  const storefrontName = opts.test ? STAGING : placed > NOW - 45 * DAY && r.chance(0.24) ? APP : WEB;
  const courier = r.pick(COURIERS);
  const awb = `${r.int(10_000_000, 99_999_999)}${r.int(100, 999)}`;

  // 1. Plan the whole life of the order.
  const plan: OrderEvent[] = [];
  let cursor = placed;
  const add = (kind: OrderEventKind, delay: number, message: string) => {
    cursor += delay;
    plan.push({ at: iso(cursor), kind, message });
  };
  add("placed", 0, `Placed on ${storefrontName}`);
  let ended = false;
  if (cod) {
    if (r.chance(0.06)) {
      add("cancelled", r.int(20, 40) * HOUR, "Cancelled: the customer did not confirm cash on delivery");
      ended = true;
    } else add("confirmed", r.int(10, 90) * MIN, "Cash on delivery confirmed by the customer on WhatsApp");
  } else add("paid", MIN, `Paid by ${METHOD_LABEL[method]}`);

  if (!ended && r.chance(0.03)) {
    add("cancelled", r.int(1, 4) * HOUR, "Cancelled at the customer’s request");
    if (!cod) add("refunded", 20 * MIN, `Refund of ${money(total)} issued to the original payment method`);
    ended = true;
  }
  if (!ended) {
    add("packed", r.int(2, 10) * HOUR, "Packed at Jaipur warehouse");
    add("shipped", r.int(6, 18) * HOUR, `Handed to ${courier} · AWB ${awb}`);
    add("out_for_delivery", r.int(24, 60) * HOUR, `Out for delivery in ${c.address.city}`);
    let delivered = true;
    if (r.chance(cod ? 0.24 : 0.05)) {
      add("ndr", r.int(3, 8) * HOUR, `Delivery attempt failed: ${r.pick(NDR_REASONS)}`);
      if (r.chance(0.55)) {
        add("out_for_delivery", r.int(20, 30) * HOUR, "Second attempt: out for delivery");
      } else {
        delivered = false;
        add("rto", r.int(30, 60) * HOUR, "Returning to Jaipur warehouse (RTO)");
        if (!cod) add("refunded", r.int(1, 3) * HOUR, `Refund of ${money(total)} issued to the original payment method`);
      }
    }
    if (delivered) {
      add("delivered", r.int(3, 9) * HOUR, `Delivered in ${c.address.city}`);
      if (cod) add("paid", 0, "Cash collected by the courier");
      if (r.chance(0.05)) {
        add("returned", r.int(48, 120) * HOUR, "Return received and checked");
        add(
          "refunded",
          r.int(1, 4) * HOUR,
          `Refund of ${money(total)} ${cod ? "sent by bank transfer" : "issued to the original payment method"}`,
        );
      }
    }
  }

  // 2. Keep only what has already happened. Times are increasing by construction.
  const events = plan.filter((e) => Date.parse(e.at) <= NOW - MIN);
  let status: FulfillmentStatus = "unfulfilled";
  for (const e of events) status = STATUS_BY_EVENT[e.kind] ?? status;
  const has = (k: OrderEventKind) => events.some((e) => e.kind === k);

  const codVerification: CodVerification = !cod ? "not_required" : has("confirmed") ? "confirmed" : "pending";
  let paymentStatus: PaymentStatus;
  if (has("refunded")) paymentStatus = "refunded";
  else if (cod && (status === "cancelled" || status === "rto")) paymentStatus = "voided";
  else if (has("paid")) paymentStatus = "paid";
  else paymentStatus = "pending";
  const ndrEvent = events.find((e) => e.kind === "ndr");

  sequence += 1;
  return {
    id: `ord_${sequence}`,
    number: `LH-${sequence}`,
    placedAt: iso(placed),
    customerName: c.name,
    city: c.address.city,
    pincode: c.address.pincode,
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
    total,
    paymentMethod: method,
    paymentStatus,
    fulfillmentStatus: status,
    codVerification,
    courier: has("shipped") ? courier : null,
    awb: has("shipped") ? awb : null,
    storefrontName,
    isTest: Boolean(opts.test),
    customer: { id: c.id, name: c.name, email: c.email, phone: c.phone, ordersCount: 0, rtoCount: 0 },
    shippingAddress: c.address,
    lines,
    subtotal,
    discount,
    couponCode: coupon?.code ?? null,
    shipping,
    tax: taxFor(lines, subtotal ? (subtotal - discount) / subtotal : 1, shipping, c.address.state),
    ndr: ndrEvent
      ? {
          reason: ndrEvent.message.replace("Delivery attempt failed: ", ""),
          attempts: events.filter((e) => e.kind === "out_for_delivery").length,
        }
      : null,
    events,
  };
}

for (let d = HISTORY_DAYS - 1; d >= 0; d--) {
  const dayStart = startOfIstDay(NOW) - d * DAY;
  const weekday = new Date(dayStart + IST_OFFSET).getUTCDay();
  const trend = 9 + (HISTORY_DAYS - 1 - d) * 0.1; // a growing brand
  const weekend = weekday === 0 || weekday === 6 ? 1.25 : 1;
  const count = Math.round(trend * weekend * (0.75 + r.next() * 0.5));
  // Orders arrive 8am–11pm IST. Today naturally has fewer because the day isn't over.
  const times = Array.from({ length: count }, () => dayStart + (8 + r.next() * 15) * HOUR)
    .filter((t) => t < NOW)
    .sort((a, b) => a - b);
  for (const t of times) orders.push(makeOrder(t));
  if (d < 10 && r.chance(0.6)) {
    const t = dayStart + (11 + r.next() * 6) * HOUR;
    if (t < NOW) orders.push(makeOrder(t, { test: true }));
  }
}
orders.sort((a, b) => b.placedAt.localeCompare(a.placedAt));

/* ================================================================== */
/* Shared definitions — every metric uses these                       */
/* ================================================================== */

/** Revenue = real (non-test) orders that were not cancelled, sent back as RTO, or returned. */
const isRevenue = (o: Order) =>
  !o.isTest && o.fulfillmentStatus !== "cancelled" && o.fulfillmentStatus !== "rto" && o.fulfillmentStatus !== "returned";
const isReal = (o: Order) => !o.isTest;
const isOpen = (o: Order) => o.fulfillmentStatus === "unfulfilled" || o.fulfillmentStatus === "packed";

/* ================================================================== */
/* Derived: customers, inventory                                      */
/* ================================================================== */

const ordersByCustomer = new Map<string, Order[]>();
for (const o of orders) if (isReal(o)) ordersByCustomer.set(o.customer.id, [...(ordersByCustomer.get(o.customer.id) ?? []), o]);
for (const o of orders) {
  const own = ordersByCustomer.get(o.customer.id) ?? [];
  o.customer.ordersCount = own.filter((x) => x.fulfillmentStatus !== "cancelled").length;
  o.customer.rtoCount = own.filter((x) => x.fulfillmentStatus === "rto").length;
}

export const customers: Customer[] = customerSeeds
  .map((seed): Customer | null => {
    const own = (ordersByCustomer.get(seed.id) ?? []).filter((o) => o.fulfillmentStatus !== "cancelled");
    if (own.length === 0) return null;
    const last = own[0]!.placedAt;
    const n = own.length;
    let segment: CustomerSegment = n >= 4 ? "loyal" : n >= 2 ? "repeat" : "new";
    if (Date.parse(last) < NOW - 45 * DAY) segment = "at_risk";
    return {
      id: seed.id,
      name: seed.name,
      email: seed.email,
      phone: seed.phone,
      city: seed.address.city,
      ordersCount: n,
      rtoCount: own.filter((o) => o.fulfillmentStatus === "rto").length,
      totalSpent: own.filter(isRevenue).reduce((s, o) => s + o.total, 0),
      firstOrderAt: own[own.length - 1]!.placedAt,
      lastOrderAt: last,
      segment,
    };
  })
  .filter((c): c is Customer => c !== null)
  .sort((a, b) => b.lastOrderAt.localeCompare(a.lastOrderAt));

const LOCATION = "Jaipur warehouse";
const inventory = new Map<string, InventoryItem>();
{
  const sold14 = new Map<string, number>();
  const sold30 = new Map<string, number>();
  const reserved = new Map<string, number>();
  for (const o of orders) {
    if (!isReal(o)) continue;
    const t = Date.parse(o.placedAt);
    for (const l of o.lines) {
      if (isRevenue(o) && t > NOW - 14 * DAY) sold14.set(l.variantId, (sold14.get(l.variantId) ?? 0) + l.quantity);
      if (isRevenue(o) && t > NOW - 30 * DAY) sold30.set(l.productId, (sold30.get(l.productId) ?? 0) + l.quantity);
      if (isOpen(o)) reserved.set(l.variantId, (reserved.get(l.variantId) ?? 0) + l.quantity);
    }
  }
  // A handful of popular variants run low or out, so there is something to act on.
  const forcedLow = new Set(["var_001_M", "var_018", "var_012_L", "var_009", "var_002_S", "var_017"]);
  const forcedOut = new Set(["var_001_S", "var_013_XL"]);

  for (const p of products) {
    for (const v of p.variants) {
      const avg = (sold14.get(v.id) ?? 0) / 14;
      const res = reserved.get(v.id) ?? 0;
      let onHand: number;
      if (p.status === "archived") onHand = 0;
      else if (p.status === "draft") onHand = 24;
      else if (forcedOut.has(v.id)) onHand = res;
      else if (forcedLow.has(v.id)) onHand = res + r.int(1, Math.max(2, Math.ceil(avg * 4)));
      else onHand = res + Math.round(avg * r.int(12, 45)) + r.int(4, 18);
      const roundedAvg = Math.round(avg * 10) / 10;
      inventory.set(v.id, {
        variantId: v.id,
        productId: p.id,
        productTitle: p.title,
        variantTitle: p.variants.length > 1 ? v.title : null,
        sku: v.sku,
        location: LOCATION,
        onHand,
        reserved: res,
        available: Math.max(0, onHand - res),
        reorderPoint: Math.max(3, Math.ceil(avg * 7)),
        avgDailySales: roundedAvg,
        daysOfCover: null,
        swatch: p.swatch,
      });
    }
    p.unitsSold30d = sold30.get(p.id) ?? 0;
  }
  refreshStock();
}

/** Recomputes derived stock numbers after any change (orders shipped, cancelled). */
function refreshStock() {
  for (const item of inventory.values()) {
    item.available = Math.max(0, item.onHand - item.reserved);
    item.daysOfCover = item.avgDailySales > 0 ? Math.floor(item.available / item.avgDailySales) : null;
  }
  for (const p of products) {
    for (const v of p.variants) v.available = inventory.get(v.id)?.available ?? 0;
    p.available = p.variants.reduce((s, v) => s + v.available, 0);
  }
}

const isActiveItem = (i: InventoryItem) => productById.get(i.productId)?.status === "active";
const isLow = (i: InventoryItem) => isActiveItem(i) && i.available > 0 && i.available <= i.reorderPoint;
const isOut = (i: InventoryItem) => isActiveItem(i) && i.available === 0;
const needsAttention = (i: InventoryItem) => isLow(i) || isOut(i);

/* ================================================================== */
/* Lists                                                              */
/* ================================================================== */

function paginate<T>(items: T[], page: number, pageSize: number): Page<T> {
  const size = Math.min(100, Math.max(1, pageSize));
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(1, page), pages);
  return { items: items.slice((p - 1) * size, p * size), total: items.length, page: p, pageSize: size };
}

const toListItem = (o: Order): OrderListItem => ({
  id: o.id,
  number: o.number,
  placedAt: o.placedAt,
  customerName: o.customerName,
  city: o.city,
  pincode: o.pincode,
  itemCount: o.itemCount,
  total: o.total,
  paymentMethod: o.paymentMethod,
  paymentStatus: o.paymentStatus,
  fulfillmentStatus: o.fulfillmentStatus,
  codVerification: o.codVerification,
  courier: o.courier,
  awb: o.awb,
  storefrontName: o.storefrontName,
  isTest: o.isTest,
});

const ORDER_FILTERS: Record<Exclude<OrderStatusFilter, "all">, (o: Order) => boolean> = {
  to_confirm: (o) => o.fulfillmentStatus === "unfulfilled" && o.codVerification === "pending",
  to_pack: (o) => o.fulfillmentStatus === "unfulfilled" && o.codVerification !== "pending",
  to_ship: (o) => o.fulfillmentStatus === "packed",
  in_transit: (o) => o.fulfillmentStatus === "shipped" || o.fulfillmentStatus === "out_for_delivery",
  ndr: (o) => o.fulfillmentStatus === "ndr",
  delivered: (o) => o.fulfillmentStatus === "delivered",
  rto: (o) => o.fulfillmentStatus === "rto",
  returns: (o) => o.fulfillmentStatus === "returned",
  cancelled: (o) => o.fulfillmentStatus === "cancelled",
};

const WORK_QUEUES = new Set<OrderStatusFilter>(["to_confirm", "to_pack", "to_ship", "ndr"]);

export const ORDER_FILTER_KEYS = ["all", ...Object.keys(ORDER_FILTERS)] as OrderStatusFilter[];

export function orderCounts(includeTest = false): OrderCounts {
  const pool = orders.filter((o) => includeTest || !o.isTest);
  const counts = { all: pool.length } as OrderCounts;
  for (const [key, test] of Object.entries(ORDER_FILTERS)) counts[key as OrderStatusFilter] = pool.filter(test).length;
  return counts;
}

export function listOrders(q: {
  status: OrderStatusFilter;
  search: string;
  includeTest: boolean;
  page: number;
  pageSize: number;
}) {
  const needle = q.search.trim().toLowerCase();
  const filtered = orders.filter(
    (o) =>
      (q.includeTest || !o.isTest) &&
      (q.status === "all" || ORDER_FILTERS[q.status](o)) &&
      (!needle ||
        o.number.toLowerCase().includes(needle) ||
        o.customerName.toLowerCase().includes(needle) ||
        o.city.toLowerCase().includes(needle) ||
        o.pincode.includes(needle) ||
        (o.awb ?? "").includes(needle)),
  );
  // Work queues are handled oldest first, so nobody's order waits longest by accident.
  if (WORK_QUEUES.has(q.status)) filtered.reverse();
  return { ...paginate(filtered.map(toListItem), q.page, q.pageSize), counts: orderCounts(q.includeTest) };
}

export function getOrder(id: string) {
  return orders.find((o) => o.id === id) ?? null;
}

const reserve = (o: Order, sign: 1 | -1, ship = false) => {
  for (const l of o.lines) {
    const item = inventory.get(l.variantId);
    if (!item) continue;
    item.reserved = Math.max(0, item.reserved + sign * l.quantity);
    if (ship) item.onHand = Math.max(0, item.onHand - l.quantity);
  }
  refreshStock();
};

export function orderAction(id: string, action: OrderAction, actor: string): Order | { error: string; status: number } {
  const o = getOrder(id);
  if (!o) return { error: "Order not found.", status: 404 };
  const now = iso(Date.now());
  if (action === "confirm_cod" && o.fulfillmentStatus === "unfulfilled" && o.codVerification === "pending") {
    o.codVerification = "confirmed";
    o.events.push({ at: now, kind: "confirmed", message: `Cash on delivery confirmed by ${actor} after a call` });
  } else if (action === "pack" && o.fulfillmentStatus === "unfulfilled" && o.codVerification !== "pending") {
    o.fulfillmentStatus = "packed";
    o.events.push({ at: now, kind: "packed", message: `Marked as packed by ${actor}` });
  } else if (action === "ship" && o.fulfillmentStatus === "packed") {
    o.fulfillmentStatus = "shipped";
    o.courier = r.pick(COURIERS);
    o.awb = `${r.int(10_000_000, 99_999_999)}${r.int(100, 999)}`;
    o.events.push({ at: now, kind: "shipped", message: `Handed to ${o.courier} · AWB ${o.awb}` });
    reserve(o, -1, true);
  } else if (action === "cancel" && isOpen(o)) {
    o.fulfillmentStatus = "cancelled";
    o.events.push({ at: now, kind: "cancelled", message: `Cancelled by ${actor}` });
    if (o.paymentMethod === "cod") o.paymentStatus = "voided";
    else {
      o.paymentStatus = "refunded";
      o.events.push({ at: now, kind: "refunded", message: `Refund of ${money(o.total)} issued to the original payment method` });
    }
    reserve(o, -1);
  } else {
    return {
      error: `This order can’t be changed that way right now (it is ${o.fulfillmentStatus.replaceAll("_", " ")}).`,
      status: 422,
    };
  }
  return o;
}

export function listProducts(q: { status: ProductStatus | "all"; search: string; page: number; pageSize: number }) {
  const needle = q.search.trim().toLowerCase();
  const filtered = products.filter(
    (p) =>
      (q.status === "all" || p.status === q.status) &&
      (!needle ||
        p.title.toLowerCase().includes(needle) ||
        p.category.toLowerCase().includes(needle) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(needle))),
  );
  const count = (s: ProductStatus) => products.filter((p) => p.status === s).length;
  return {
    ...paginate(filtered, q.page, q.pageSize),
    counts: { all: products.length, active: count("active"), draft: count("draft"), archived: count("archived") },
  };
}

export function listInventory(q: { filter: InventoryFilter; search: string; page: number; pageSize: number }) {
  const needle = q.search.trim().toLowerCase();
  const rows = [...inventory.values()].filter(isActiveItem);
  const filtered = rows
    .filter((i) => (q.filter === "all" ? true : q.filter === "attention" ? needsAttention(i) : isOut(i)))
    .filter((i) => !needle || i.productTitle.toLowerCase().includes(needle) || i.sku.toLowerCase().includes(needle))
    .sort((a, b) => (a.daysOfCover ?? Infinity) - (b.daysOfCover ?? Infinity) || a.available - b.available);
  return {
    ...paginate(filtered, q.page, q.pageSize),
    counts: { all: rows.length, attention: rows.filter(needsAttention).length, out: rows.filter(isOut).length },
    totals: {
      units: rows.reduce((s, i) => s + i.onHand, 0),
      value: rows.reduce((s, i) => s + i.onHand * (productById.get(i.productId)?.price ?? 0), 0),
    },
  };
}

export function listCustomers(q: { segment: CustomerSegment | "all"; search: string; page: number; pageSize: number }) {
  const needle = q.search.trim().toLowerCase();
  const filtered = customers.filter(
    (c) =>
      (q.segment === "all" || c.segment === q.segment) &&
      (!needle ||
        c.name.toLowerCase().includes(needle) ||
        c.city.toLowerCase().includes(needle) ||
        // Searching hidden fields would let someone confirm a guessed email, so only PII readers can.
        (can("customers.read_pii") &&
          (c.email.includes(needle) || c.phone.replace(/\D/g, "").includes(needle.replace(/\D/g, "") || "\u0000")))),
  );
  const count = (s: CustomerSegment) => customers.filter((c) => c.segment === s).length;
  return {
    ...paginate(filtered, q.page, q.pageSize),
    counts: {
      all: customers.length,
      new: count("new"),
      repeat: count("repeat"),
      loyal: count("loyal"),
      at_risk: count("at_risk"),
    },
  };
}

/* ================================================================== */
/* Analytics (what moves to ClickHouse one day)                       */
/* ================================================================== */

const RANGE_DAYS: Record<RangeKey, number> = { "7d": 7, "30d": 30, "90d": 90 };

/** Current window: the last N IST calendar days including today, up to now. Previous: the same span N days earlier. */
function windows(days: number) {
  const start = startOfIstDay(NOW) - (days - 1) * DAY;
  return { days, start, end: NOW, prevStart: start - days * DAY, prevEnd: NOW - days * DAY };
}

const placedIn = (o: Order, from: number, to: number) => {
  const t = Date.parse(o.placedAt);
  return t >= from && t <= to;
};
const revenueOf = (list: Order[]) => list.filter(isRevenue).reduce((s, o) => s + o.total, 0);

function daily(days: number): DailyPoint[] {
  const w = windows(days);
  const points: DailyPoint[] = [];
  for (let i = 0; i < days; i++) {
    const from = w.start + i * DAY;
    const to = Math.min(from + DAY - 1, NOW);
    const prevFrom = from - days * DAY;
    const prevTo = Math.min(prevFrom + DAY - 1, w.prevEnd); // same time-of-day cut-off as the KPIs
    const cur = orders.filter((o) => placedIn(o, from, to));
    points.push({
      date: istDate(from),
      sales: revenueOf(cur),
      orders: cur.filter(isRevenue).length,
      previousSales: revenueOf(orders.filter((o) => placedIn(o, prevFrom, prevTo))),
    });
  }
  return points;
}

/** RTO rate by when things happened (event time), not when the order was placed. */
function rtoRate(from: number, to: number) {
  let rto = 0;
  let delivered = 0;
  for (const o of orders) {
    if (o.isTest) continue;
    for (const e of o.events) {
      const t = Date.parse(e.at);
      if (t < from || t > to) continue;
      if (e.kind === "rto") rto++;
      else if (e.kind === "delivered") delivered++;
    }
  }
  return rto + delivered ? (rto / (rto + delivered)) * 100 : 0;
}

function topProducts(list: Order[], limitN: number): TopProduct[] {
  const map = new Map<string, TopProduct>();
  for (const o of list) {
    if (!isRevenue(o)) continue;
    for (const l of o.lines) {
      const row = map.get(l.productId) ?? { productId: l.productId, title: l.title, units: 0, revenue: 0, swatch: l.swatch };
      row.units += l.quantity;
      row.revenue += l.total;
      map.set(l.productId, row);
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limitN);
}

function metricsFor(days: number) {
  const w = windows(days);
  const cur = orders.filter((o) => placedIn(o, w.start, w.end));
  const prev = orders.filter((o) => placedIn(o, w.prevStart, w.prevEnd));
  const curSales = revenueOf(cur);
  const prevSales = revenueOf(prev);
  const curCount = cur.filter(isRevenue).length;
  const prevCount = prev.filter(isRevenue).length;
  return {
    w,
    cur,
    prev,
    netSales: { value: curSales, previous: prevSales },
    orders: { value: curCount, previous: prevCount },
    averageOrderValue: {
      value: curCount ? Math.round(curSales / curCount) : 0,
      previous: prevCount ? Math.round(prevSales / prevCount) : 0,
    },
    rtoRate: { value: rtoRate(w.start, w.end), previous: rtoRate(w.prevStart, w.prevEnd) },
  };
}

/** A task is only shown to someone who can open the page it links to. */
const TASK_ACCESS: Record<Task["kind"], { feature: FeatureKey; permission: Permission }> = {
  to_confirm: { feature: "orders", permission: "orders.read" },
  to_pack: { feature: "orders", permission: "orders.read" },
  to_ship: { feature: "orders", permission: "orders.read" },
  ndr: { feature: "orders", permission: "orders.read" },
  low_stock: { feature: "inventory", permission: "inventory.read" },
  webhook_failing: { feature: "webhooks", permission: "webhooks.manage" },
};

export function homeSummary(range: RangeKey): HomeSummary {
  const real = orders.filter(isReal);
  const counts = orderCounts();
  const attention = [...inventory.values()].filter(needsAttention).length;
  const failing = webhooks.filter((wh) => wh.status === "failing").length;

  // Every task count must equal the length of the list its link opens (tested).
  const tasks: Task[] = [
    {
      id: "confirm",
      kind: "to_confirm",
      count: counts.to_confirm,
      label: "COD orders to confirm",
      href: "/orders?status=to_confirm",
      tone: "warn",
    },
    { id: "pack", kind: "to_pack", count: counts.to_pack, label: "Orders to pack", href: "/orders?status=to_pack", tone: "warn" },
    {
      id: "ship",
      kind: "to_ship",
      count: counts.to_ship,
      label: "Waiting for courier pickup",
      href: "/orders?status=to_ship",
      tone: "warn",
    },
    { id: "ndr", kind: "ndr", count: counts.ndr, label: "Failed deliveries to resolve", href: "/orders?status=ndr", tone: "bad" },
    {
      id: "stock",
      kind: "low_stock",
      count: attention,
      label: "Items low or sold out",
      href: "/inventory?filter=attention",
      tone: "bad",
    },
    { id: "webhooks", kind: "webhook_failing", count: failing, label: "Webhook failing", href: "/developers", tone: "bad" },
  ];
  const visible = tasks.filter(
    (t) => t.count > 0 && hasFeature(TASK_ACCESS[t.kind].feature) && can(TASK_ACCESS[t.kind].permission),
  );

  let sales: HomeSales | null = null;
  if (can("insights.read")) {
    const m = metricsFor(RANGE_DAYS[range]);
    sales = {
      netSales: m.netSales,
      orders: m.orders,
      averageOrderValue: m.averageOrderValue,
      rtoRate: m.rtoRate,
      daily: daily(RANGE_DAYS[range]),
      topProducts: topProducts(m.cur, 5),
    };
  }

  return { range, lastOrderAt: real[0]?.placedAt ?? null, tasks: visible, sales };
}

export function insights(range: RangeKey): Insights {
  const m = metricsFor(RANGE_DAYS[range]);
  const cur = m.cur.filter(isRevenue);
  const prev = m.prev.filter(isRevenue);

  const group = <K extends string>(list: Order[], key: (o: Order) => K) => {
    const out = new Map<K, { revenue: number; orders: number }>();
    for (const o of list) {
      const row = out.get(key(o)) ?? { revenue: 0, orders: 0 };
      row.revenue += o.total;
      row.orders += 1;
      out.set(key(o), row);
    }
    return [...out];
  };

  // Category sales: each line's share of the discount is taken off; shipping is excluded.
  const byCategory = new Map<string, { revenue: number; units: number }>();
  for (const o of cur) {
    const ratio = o.subtotal ? (o.subtotal - o.discount) / o.subtotal : 1;
    for (const l of o.lines) {
      const cat = productById.get(l.productId)?.category ?? "Other";
      const row = byCategory.get(cat) ?? { revenue: 0, units: 0 };
      row.revenue += Math.round(l.total * ratio);
      row.units += l.quantity;
      byCategory.set(cat, row);
    }
  }

  const firstOrderAt = new Map<string, number>();
  for (const o of [...orders].reverse())
    if (isRevenue(o) && !firstOrderAt.has(o.customer.id)) firstOrderAt.set(o.customer.id, Date.parse(o.placedAt));
  const repeatRate = (list: Order[]) =>
    list.length
      ? (list.filter((o) => Date.parse(o.placedAt) > (firstOrderAt.get(o.customer.id) ?? Infinity)).length / list.length) * 100
      : 0;
  const codShare = (list: Order[]) =>
    list.length ? (list.filter((o) => o.paymentMethod === "cod").length / list.length) * 100 : 0;
  const newCustomers = (from: number, to: number) => [...firstOrderAt.values()].filter((t) => t >= from && t <= to).length;

  return {
    range,
    netSales: m.netSales,
    orders: m.orders,
    daily: daily(RANGE_DAYS[range]),
    byCity: group(cur, (o) => o.city)
      .map(([city, v]) => ({ city, ...v }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8),
    byPaymentMethod: group(cur, (o) => o.paymentMethod)
      .map(([method, v]) => ({ method, ...v }))
      .sort((a, b) => b.revenue - a.revenue),
    byCategory: [...byCategory].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.revenue - a.revenue),
    repeatCustomerRate: { value: repeatRate(cur), previous: repeatRate(prev) },
    codShare: { value: codShare(cur), previous: codShare(prev) },
    rtoRate: m.rtoRate,
    newCustomers: { value: newCustomers(m.w.start, m.w.end), previous: newCustomers(m.w.prevStart, m.w.prevEnd) },
  };
}

/* ================================================================== */
/* AI assistant (rule-based stand-in for LLM + fixed analytics tools) */
/* ================================================================== */

const CITY_ALIASES: Record<string, string> = {
  delhi: "New Delhi",
  "new delhi": "New Delhi",
  bangalore: "Bengaluru",
  bengaluru: "Bengaluru",
  bombay: "Mumbai",
  mumbai: "Mumbai",
  mysore: "Mysuru",
  mysuru: "Mysuru",
  calcutta: "Kolkata",
  kolkata: "Kolkata",
  madras: "Chennai",
  chennai: "Chennai",
  pune: "Pune",
  hyderabad: "Hyderabad",
  jaipur: "Jaipur",
  ahmedabad: "Ahmedabad",
  kochi: "Kochi",
  cochin: "Kochi",
  indore: "Indore",
  lucknow: "Lucknow",
  chandigarh: "Chandigarh",
};
const CATEGORY_PATTERNS: [RegExp, string][] = [
  [/\bkurtas?\b|\bkaftans?\b/, "Kurtas"],
  [/\bsar(?:ee|i)s?\b/, "Sarees"],
  [/\bstoles?\b|\bdupattas?\b|\bshawls?\b/, "Stoles"],
  [/(?<!t-)\bshirts?\b/, "Shirts"],
  [/\bbags?\b|\btotes?\b|\bslings?\b/, "Bags"],
  [/\bhome\b|\bbedcovers?\b|\brugs?\b|\bcushions?\b/, "Home"],
];

function parsePeriod(q: string): { days: number; label: string; caveat: string | null } {
  if (/\btoday\b/.test(q)) return { days: 1, label: "Today", caveat: null };
  if (/\b(this|last|past) week\b|\b7 days\b|\bweekly\b/.test(q)) return { days: 7, label: "Last 7 days", caveat: null };
  if (/\bquarter\b|\b90 days\b|\b3 months\b|\bthree months\b/.test(q)) return { days: 90, label: "Last 90 days", caveat: null };
  if (/\b(this|last|past) month\b|\b30 days\b|\bmonthly\b/.test(q)) return { days: 30, label: "Last 30 days", caveat: null };
  if (/\byesterday\b|\byear\b|\b\d+\s*(days?|weeks?|months?)\b|\bweekend\b|\bsince\b/.test(q))
    return {
      days: 30,
      label: "Last 30 days",
      caveat: "I can answer for today, the last 7, 30 or 90 days. I used the last 30 days.",
    };
  return { days: 30, label: "Last 30 days", caveat: null };
}

export function ask(question: string): AssistantAnswer | { error: "limit_reached" } {
  const quota = limit("ai_questions");
  if (quota.max !== null && quota.used >= quota.max) return { error: "limit_reached" };
  state.aiQuestionsUsed += 1;

  const q = question.toLowerCase().trim();
  const period = parsePeriod(q);
  const w = windows(period.days);
  const cityKey = Object.keys(CITY_ALIASES)
    .sort((a, b) => b.length - a.length)
    .find((k) => new RegExp(`\\b${k}\\b`).test(q));
  const city = cityKey ? CITY_ALIASES[cityKey]! : null;
  const category = CATEGORY_PATTERNS.find(([re]) => re.test(q))?.[1] ?? null;
  const scoped = orders.filter((o) => placedIn(o, w.start, w.end) && isRevenue(o) && (!city || o.city === city));

  const scope = [period.label, city ? `City: ${city}` : null, category ? `Category: ${category}` : null].filter(
    (x): x is string => Boolean(x),
  );
  const caveats = period.caveat ? [period.caveat] : [];
  const base = { id: `ans_${state.aiQuestionsUsed}`, question, usage: limit("ai_questions") };
  const revenueRule = "Net sales count orders that were not cancelled, sent back as RTO, returned, or placed as tests.";

  if (/\b(low[- ]stock|stocks?|re-?stock(s|ed|ing)?|running (low|out)|runs? out|out of stock|inventory|sold out)\b/.test(q)) {
    const rows = [...inventory.values()]
      .filter(needsAttention)
      .sort((a, b) => (a.daysOfCover ?? Infinity) - (b.daysOfCover ?? Infinity) || a.available - b.available)
      .slice(0, 8);
    return {
      ...base,
      answer: rows.length
        ? `${rows.length} items need restocking. ${rows[0]!.productTitle}${rows[0]!.variantTitle ? ` (${rows[0]!.variantTitle})` : ""} is the most urgent with ${rows[0]!.available} left.`
        : "Nothing is running low right now.",
      table: {
        columns: ["Product", "SKU", "Available", "Sells per day", "Days left"],
        rows: rows.map((i) => [
          `${i.productTitle}${i.variantTitle ? ` · ${i.variantTitle}` : ""}`,
          i.sku,
          i.available,
          i.avgDailySales,
          formatDaysLeft(i.available, i.daysOfCover),
        ]),
      },
      scope: ["Stock right now", LOCATION],
      caveats:
        city || category ? ["Stock is not split by city or category, so those parts of the question were not applied."] : [],
      explanation:
        "An item needs restocking when what’s available (on hand minus items reserved for unshipped orders) is at or below its reorder point: about one week of sales at the last 14 days’ pace.",
      query:
        "SELECT sku, available, avg_daily_sales, available / NULLIF(avg_daily_sales, 0) AS days_left\nFROM inventory.stock_levels\nWHERE available <= reorder_point\nORDER BY days_left NULLS LAST",
    };
  }

  if (/\bcod\b|cash on delivery/.test(q)) {
    const cod = scoped.filter((o) => o.paymentMethod === "cod");
    const share = scoped.length ? (cod.length / scoped.length) * 100 : 0;
    const pending = orders.filter(
      (o) =>
        !o.isTest &&
        o.paymentMethod === "cod" &&
        o.paymentStatus === "pending" &&
        placedIn(o, w.start, w.end) &&
        (!city || o.city === city),
    );
    return {
      ...base,
      answer: `${share.toFixed(1)}% of orders${city ? ` in ${city}` : ""} were cash on delivery (${cod.length} of ${scoped.length}). ${money(pending.reduce((s, o) => s + o.total, 0))} from ${pending.length} of those orders is still to be collected.`,
      table: null,
      scope,
      caveats,
      explanation: `COD share is COD orders divided by all orders in the period. ${revenueRule} “To be collected” is COD orders not yet delivered.`,
      query: `SELECT payment_method, count(*)\nFROM orders.orders\nWHERE placed_at >= $1 AND is_test = false\n  AND status NOT IN ('cancelled','rto','returned')${city ? "\n  AND city = $2" : ""}\nGROUP BY payment_method`,
    };
  }

  if (/\b(city|cities|where|region|state)\b/.test(q) && !city) {
    const rows = [...scoped.reduce((acc, o) => acc.set(o.city, (acc.get(o.city) ?? 0) + o.total), new Map<string, number>())]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    return {
      ...base,
      answer: rows.length
        ? `${rows[0]![0]} brought in the most sales: ${money(rows[0]![1])}.`
        : "There were no sales in this period.",
      table: { columns: ["City", "Net sales"], rows: rows.map(([c, v]) => [c, money(v)]) },
      scope,
      caveats: category ? [...caveats, "City totals include every category."] : caveats,
      explanation: `Net sales grouped by the shipping city. ${revenueRule}`,
      query:
        "SELECT city, sum(total)\nFROM orders.orders\nWHERE placed_at >= $1 AND is_test = false\n  AND status NOT IN ('cancelled','rto','returned')\nGROUP BY city ORDER BY 2 DESC",
    };
  }

  if (/\b(repeat|loyal|returning customers?|come back|regulars?)\b/.test(q)) {
    const pool = customers.filter((c) => !city || c.city === city);
    const repeat = pool.filter((c) => c.ordersCount > 1).length;
    const top = [...pool].sort((a, b) => b.totalSpent - a.totalSpent).slice(0, 6);
    return {
      ...base,
      answer: `${repeat} of ${pool.length} customers${city ? ` in ${city}` : ""} (${pool.length ? Math.round((repeat / pool.length) * 100) : 0}%) have ordered more than once. These spent the most.`,
      table: {
        columns: ["Customer", "City", "Orders", "Spent"],
        rows: top.map((c) => [c.name, c.city, c.ordersCount, money(c.totalSpent)]),
      },
      scope: ["All time", ...(city ? [`City: ${city}`] : [])],
      caveats:
        period.caveat || /month|week|days|quarter|today/.test(q)
          ? ["Repeat customers are counted over all time, not just the period you asked about."]
          : [],
      explanation: "A repeat customer has more than one order that wasn’t cancelled. Spend counts net sales only.",
      query:
        "SELECT customer_id, count(*), sum(total)\nFROM orders.orders\nWHERE is_test = false AND status <> 'cancelled'\nGROUP BY customer_id\nORDER BY 3 DESC",
    };
  }

  if (/\b(best|top|sell|sells|selling|sold|popular|bestsellers?)\b/.test(q)) {
    const rows = topProducts(
      scoped.map((o) => ({
        ...o,
        lines: o.lines.filter((l) => !category || productById.get(l.productId)?.category === category),
      })),
      6,
    ).filter((p) => p.units > 0);
    const what = category ? category.toLowerCase() : "products";
    return {
      ...base,
      answer: rows.length
        ? `${rows[0]!.title} sold the most among ${what}${city ? ` in ${city}` : ""}: ${rows[0]!.units} units, ${money(rows[0]!.revenue)}.`
        : `No ${what} sold${city ? ` in ${city}` : ""} in this period.`,
      table: rows.length
        ? { columns: ["Product", "Units", "Sales"], rows: rows.map((p) => [p.title, p.units, money(p.revenue)]) }
        : null,
      scope,
      caveats,
      explanation: `Products ranked by sales value (price × quantity before order-level discounts). ${revenueRule}`,
      query: `SELECT product_title, sum(quantity), sum(line_total)\nFROM orders.order_lines JOIN orders.orders USING (order_id)\nWHERE placed_at >= $1 AND is_test = false\n  AND status NOT IN ('cancelled','rto','returned')${city ? "\n  AND city = $2" : ""}${category ? `\n  AND category = $${city ? 3 : 2}` : ""}\nGROUP BY product_title ORDER BY 3 DESC`,
    };
  }

  if (/\b(sales|revenue|earn|made|turnover|gmv)\b/.test(q)) {
    const total = scoped.reduce((s, o) => s + o.total, 0);
    return {
      ...base,
      answer: `Net sales${city ? ` in ${city}` : ""} were ${money(total)} from ${scoped.length} orders.`,
      table: null,
      scope,
      caveats: category ? [...caveats, "This total includes every category."] : caveats,
      explanation: `Net sales are order totals after discounts, including shipping. ${revenueRule}`,
      query: `SELECT sum(total), count(*)\nFROM orders.orders\nWHERE placed_at >= $1 AND is_test = false\n  AND status NOT IN ('cancelled','rto','returned')${city ? "\n  AND city = $2" : ""}`,
    };
  }

  return {
    ...base,
    answer:
      "I can’t answer that from your store data yet. I can tell you about sales, best sellers, cities, cash on delivery, stock that needs restocking, and repeat customers.",
    table: null,
    scope: [],
    caveats: [],
    explanation: "Questions are matched to a fixed set of reports that run on your store’s data only.",
    query: null,
  };
}

/* ================================================================== */
/* Developers                                                         */
/* ================================================================== */

export const storefronts: Storefront[] = [
  {
    id: "sf_web",
    name: "Website",
    domain: "loomhouse.example",
    kind: "web",
    environment: "live",
    publishableKey: "pk_live_lh7Hq2mXc9Lw4tRb8NvKe2",
    allowedOrigins: ["https://loomhouse.example", "https://www.loomhouse.example"],
    requests24h: 48_210,
    lastRequestAt: iso(NOW - 40_000),
    createdAt: iso(NOW - HISTORY_DAYS * DAY),
  },
  {
    id: "sf_app",
    name: "Mobile app",
    domain: "Android and iOS",
    kind: "mobile_app",
    environment: "live",
    publishableKey: "pk_live_lhQa31Vn7Ke2Dp5Yz0Rt8M",
    allowedOrigins: [],
    requests24h: 12_640,
    lastRequestAt: iso(NOW - 3 * MIN),
    createdAt: iso(NOW - 45 * DAY),
  },
  {
    id: "sf_staging",
    name: "Staging site",
    domain: "staging.loomhouse.example",
    kind: "web",
    environment: "test",
    publishableKey: "pk_test_lhUx84Jr0Gm6Ws2Ht7Pq1B",
    allowedOrigins: ["https://staging.loomhouse.example", "http://localhost:3000"],
    requests24h: 312,
    lastRequestAt: iso(NOW - 5 * HOUR),
    createdAt: iso(NOW - 12 * DAY),
  },
];

export const apiKeys: ApiKey[] = [
  {
    id: "key_tally",
    name: "Tally accounting sync",
    prefix: "sk_live_4f2a9c1e",
    environment: "live",
    scopes: ["orders:read"],
    createdAt: iso(NOW - 80 * DAY),
    lastUsedAt: iso(NOW - 2 * HOUR),
  },
  {
    id: "key_scanner",
    name: "Warehouse barcode scanner",
    prefix: "sk_live_9b7d03aa",
    environment: "live",
    scopes: ["orders:write", "inventory:write"],
    createdAt: iso(NOW - 31 * DAY),
    lastUsedAt: iso(NOW - 25 * MIN),
  },
];

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const randomString = (n: number) => {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => BASE62[b % 62]).join("");
};

export function createApiKey(name: string, scopes: ApiScope[], environment: KeyEnvironment): CreatedApiKey {
  const prefix = `sk_${environment}_${randomString(8).toLowerCase()}`;
  const key: ApiKey = {
    id: `key_${randomString(10)}`,
    name,
    prefix,
    environment,
    scopes,
    createdAt: iso(Date.now()),
    lastUsedAt: null,
  };
  apiKeys.unshift(key);
  return { ...key, secret: `${prefix}_${randomString(32)}` };
}

export function revokeApiKey(id: string) {
  const i = apiKeys.findIndex((k) => k.id === id);
  if (i >= 0) apiKeys.splice(i, 1);
  return i >= 0;
}

export const webhooks: Webhook[] = [
  {
    id: "wh_orders",
    url: "https://hooks.loomhouse.example/myntup/orders",
    events: ["order.placed", "order.shipped", "order.delivered", "order.rto"],
    status: "active",
    lastDeliveryAt: iso(NOW - 6 * MIN),
    lastStatusCode: 200,
  },
  {
    id: "wh_tally",
    url: "https://accounts.loomhouse.example/tally-sync",
    events: ["order.paid"],
    status: "failing",
    lastDeliveryAt: iso(NOW - 2 * HOUR),
    lastStatusCode: 502,
  },
];
