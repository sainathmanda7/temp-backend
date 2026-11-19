import type { Plan, Session } from "@myntup/api-types";
import { canWrite, featureState } from "./access";

const plans = [
  { id: "starter", name: "Starter", isPublic: true, features: ["orders"] },
  { id: "growth", name: "Growth", isPublic: true, features: ["orders", "insights.reports"] },
  { id: "secret", name: "Internal", isPublic: false, features: ["orders", "ai.search"] },
] as Plan[];

function session(overrides: Partial<Session> = {}): Session {
  return {
    permissions: ["orders.read", "insights.read"],
    access: {
      plan: { id: "starter", name: "Starter" },
      status: "active",
      features: ["orders"],
      limits: {},
      trialEndsAt: null,
      graceUntil: null,
    },
    impersonation: null,
    ...overrides,
  } as Session;
}

describe("featureState", () => {
  it("is available when the plan has it and the role allows it", () => {
    expect(featureState(session(), "orders", plans)).toEqual({ kind: "available" });
  });

  it("is locked with the cheapest public plan when the plan lacks it", () => {
    expect(featureState(session(), "insights.reports", plans)).toEqual({
      kind: "locked",
      plan: { id: "growth", name: "Growth" },
    });
  });

  it("is hidden when the role does not allow it, even if the plan has it", () => {
    const packer = session({ permissions: ["orders.read"] });
    expect(featureState(packer, "insights.reports", plans)).toEqual({ kind: "hidden" });
  });

  it("is hidden when only a private plan offers it", () => {
    expect(featureState(session(), "ai.search", plans)).toEqual({ kind: "hidden" });
  });

  it("stays locked (not hidden) while plans are loading", () => {
    expect(featureState(session(), "insights.reports", undefined)).toEqual({ kind: "locked", plan: null });
  });
});

describe("canWrite", () => {
  it("blocks changes in read-only mode and read-only support sessions", () => {
    expect(canWrite(session())).toBe(true);
    expect(canWrite(session({ access: { ...session().access, status: "read_only" } }))).toBe(false);
    expect(
      canWrite(
        session({ impersonation: { by: "Support", mode: "read_only", reason: "Ticket 12", expiresAt: "2026-11-19T12:00:00Z" } }),
      ),
    ).toBe(false);
  });
});
