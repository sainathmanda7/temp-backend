/**
 * The sample store is the specification for the real analytics, so its
 * numbers must agree with each other. These tests pin the definitions the
 * Go backend will have to match.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

type Db = typeof import("./db");
let db: Db;

beforeAll(async () => {
  // A fixed "now" (a Thursday afternoon in IST) makes the generated store identical on every run.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-19T09:30:00Z"));
  db = await import("./db");
});

describe("orders", () => {
  it("have events in time order, all in the past", () => {
    for (const o of db.orders) {
      const times = o.events.map((e) => Date.parse(e.at));
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(Math.max(...times)).toBeLessThanOrEqual(db.NOW);
      expect(o.events[0]?.kind).toBe("placed");
    }
  });

  it("have a status that matches their last fulfilment event", () => {
    for (const o of db.orders) {
      const kinds = o.events.map((e) => e.kind);
      if (o.fulfillmentStatus === "delivered") expect(kinds).toContain("delivered");
      if (o.fulfillmentStatus === "unfulfilled") expect(kinds).not.toContain("packed");
      if (o.fulfillmentStatus === "rto") expect(kinds).toContain("ndr");
    }
  });

  it("never mark unpaid cash on delivery as paid", () => {
    for (const o of db.orders.filter((x) => x.paymentMethod === "cod")) {
      if (o.paymentStatus === "paid") expect(o.events.some((e) => e.kind === "delivered")).toBe(true);
      if (o.fulfillmentStatus === "rto" || o.fulfillmentStatus === "cancelled") expect(o.paymentStatus).toBe("voided");
    }
  });

  it("split GST into CGST+SGST inside the brand's state and IGST outside it", () => {
    for (const o of db.orders) {
      const inside = o.shippingAddress.state === "Rajasthan";
      expect(o.tax.igst === 0).toBe(inside);
      if (inside) expect(Math.abs(o.tax.cgst - o.tax.sgst)).toBeLessThanOrEqual(1);
    }
  });

  it("add up: total = subtotal - discount + shipping", () => {
    for (const o of db.orders) expect(o.total).toBe(o.subtotal - o.discount + o.shipping);
  });

  it("include shipping in GST: taxable value + tax = order total (within rounding)", () => {
    for (const o of db.orders) {
      const { taxableValue, cgst, sgst, igst } = o.tax;
      expect(Math.abs(taxableValue + cgst + sgst + igst - o.total)).toBeLessThanOrEqual(1);
    }
  });
});

describe("home summary", () => {
  afterEach(() => db.setDemo({ planId: "growth", roleKey: "owner" }));

  it.each(["7d", "30d", "90d"] as const)("net sales equal the sum of the daily chart (%s)", (range) => {
    const s = db.homeSummary(range).sales!;
    expect(s.daily.reduce((t, d) => t + d.sales, 0)).toBe(s.netSales.value);
    expect(s.daily.reduce((t, d) => t + d.orders, 0)).toBe(s.orders.value);
    expect(s.daily.reduce((t, d) => t + d.previousSales, 0)).toBe(s.netSales.previous);
    expect(Number.isInteger(s.averageOrderValue.value)).toBe(true);
  });

  it("gives every task the same count as the list its link opens", () => {
    const tasks = db.homeSummary("30d").tasks;
    expect(tasks.length).toBeGreaterThan(0);
    for (const t of tasks) {
      const url = new URL(t.href, "http://x");
      if (url.pathname === "/orders") {
        const status = url.searchParams.get("status") as never;
        expect(t.count, t.kind).toBe(db.listOrders({ status, search: "", includeTest: false, page: 1, pageSize: 1 }).total);
      } else if (url.pathname === "/inventory") {
        expect(t.count, t.kind).toBe(db.listInventory({ filter: "attention", search: "", page: 1, pageSize: 1 }).total);
      } else if (url.pathname === "/developers") {
        expect(t.count).toBe(db.webhooks.filter((w) => w.status === "failing").length);
      } else {
        throw new Error(`untested task link ${t.href}`);
      }
    }
  });

  it("never sends sales figures to roles without report access", () => {
    db.setDemo({ roleKey: "packer" });
    expect(db.homeSummary("30d").sales).toBeNull();
  });

  it("only sends tasks the person can act on", () => {
    db.setDemo({ roleKey: "support" }); // no inventory.read, no webhooks.manage
    const kinds = db.homeSummary("30d").tasks.map((t) => t.kind);
    expect(kinds).not.toContain("low_stock");
    expect(kinds).not.toContain("webhook_failing");
    db.setDemo({ planId: "starter", roleKey: "owner" }); // webhooks not in plan
    expect(db.homeSummary("30d").tasks.map((t) => t.kind)).not.toContain("webhook_failing");
  });
});

describe("customer search", () => {
  afterEach(() => db.setDemo({ roleKey: "owner" }));

  it("cannot be used to confirm a hidden email", () => {
    const someone = db.customers[0]!;
    const local = someone.email.split("@")[0]!;
    expect(db.listCustomers({ segment: "all", search: local, page: 1, pageSize: 25 }).total).toBeGreaterThan(0);
    db.setDemo({ roleKey: "accountant" }); // customers.read without customers.read_pii
    expect(db.listCustomers({ segment: "all", search: local, page: 1, pageSize: 25 }).total).toBe(0);
  });
});

describe("realism (a CEO should recognise these numbers)", () => {
  it("has a believable repeat-buyer share, COD share and RTO rate", () => {
    const i = db.insights("30d");
    expect(i.repeatCustomerRate.value).toBeGreaterThan(15);
    expect(i.repeatCustomerRate.value).toBeLessThan(45);
    expect(i.codShare.value).toBeGreaterThan(10);
    expect(i.codShare.value).toBeLessThan(40);
    expect(i.rtoRate.value).toBeLessThan(15);
  });

  it("lists work queues oldest first", () => {
    const page = db.listOrders({ status: "to_pack", search: "", includeTest: false, page: 1, pageSize: 100 });
    const times = page.items.map((o) => o.placedAt);
    expect(times).toEqual([...times].sort());
  });
});

describe("lists", () => {
  it("clamp out-of-range pages instead of returning nothing", () => {
    const page = db.listOrders({ status: "all", search: "", includeTest: false, page: 9999, pageSize: 25 });
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.page).toBe(Math.ceil(page.total / 25));
  });

  it("hide test orders unless asked", () => {
    const real = db.listOrders({ status: "all", search: "", includeTest: false, page: 1, pageSize: 100 });
    const all = db.listOrders({ status: "all", search: "", includeTest: true, page: 1, pageSize: 100 });
    expect(real.items.every((o) => !o.isTest)).toBe(true);
    expect(all.total).toBeGreaterThan(real.total);
  });
});

describe("assistant", () => {
  const answer = (q: string) => {
    const a = db.ask(q);
    if ("error" in a) throw new Error("quota");
    return a;
  };

  it("understands city nicknames", () => {
    expect(answer("What sold best in Bangalore last month?").scope).toContain("City: Bengaluru");
    expect(answer("sales in delhi this week").scope).toContain("City: New Delhi");
  });

  it("does not mistake words containing 'cod' for cash on delivery", () => {
    expect(answer("Which barcode products sell best?").answer).not.toMatch(/cash on delivery/);
    expect(answer("How much was COD last week?").answer).toMatch(/cash on delivery/);
  });

  it("routes stock questions to inventory", () => {
    expect(answer("What is running low?").scope).toContain("Stock right now");
    expect(answer("Which items need restocking?").scope).toContain("Stock right now");
  });

  it("says when it changed the period it was asked about", () => {
    expect(answer("sales since Diwali").caveats.join(" ")).toMatch(/last 30 days/);
  });

  it("filters best sellers by category", () => {
    const a = answer("best selling sarees this quarter");
    expect(a.scope).toEqual(["Last 90 days", "Category: Sarees"]);
    for (const row of a.table?.rows ?? []) expect(String(row[0])).toMatch(/saree/i);
  });

  it("admits when it cannot answer", () => {
    expect(answer("What's the weather in Goa?").query).toBeNull();
  });
});
