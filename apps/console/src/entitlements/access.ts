import type { FeatureKey, Permission, Plan, PlanSummary, Session } from "@myntup/api-types";
import { FEATURE_PERMISSION } from "./features";

/**
 * What the console does with a feature, decided in one place:
 *
 *   available — in the plan and the role allows it
 *   locked    — the role would allow it, but the plan doesn't include it.
 *               Shown with a plan tag, because the brand may want it.
 *   hidden    — the role doesn't allow it, or no plan offers it (or the
 *               super-admin switched it off for this brand). Not shown at all:
 *               a packer never needs to see an advert for AI reports.
 */
export type FeatureState = { kind: "available" } | { kind: "locked"; plan: PlanSummary | null } | { kind: "hidden" };

export function featureState(session: Session, feature: FeatureKey, plans: Plan[] | undefined): FeatureState {
  const permission = FEATURE_PERMISSION[feature];
  if (permission && !session.permissions.includes(permission)) return { kind: "hidden" };
  if (session.access.features.includes(feature)) return { kind: "available" };
  // Until plans load we can't name the plan, but the feature is still locked rather than hidden.
  if (!plans) return { kind: "locked", plan: null };
  const plan = plans.find((p) => p.isPublic && p.features.includes(feature));
  return plan ? { kind: "locked", plan: { id: plan.id, name: plan.name } } : { kind: "hidden" };
}

export function can(session: Session, permission: Permission) {
  return session.permissions.includes(permission);
}

/** Read-only mode (unpaid, or a super-admin viewing in read-only) blocks every change. */
export function canWrite(session: Session) {
  return session.access.status !== "read_only" && session.impersonation?.mode !== "read_only";
}
