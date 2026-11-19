import type { ReactNode } from "react";
import type { FeatureKey } from "@myntup/api-types";
import { NotFoundPage } from "@/app/NotFoundPage";
import { LockedFeature } from "./LockedFeature";
import { useAccess } from "./useAccess";

/**
 * Route guard. Hidden features behave like pages that don't exist (the same
 * way the API answers 404 rather than 403 for other brands' data). Locked
 * features explain what the plan would add.
 *
 * This is for comfort only: the API refuses the same requests on its own.
 */
export function RequireFeature({ feature, children }: { feature: FeatureKey; children: ReactNode }) {
  const state = useAccess().feature(feature);
  if (state.kind === "hidden") return <NotFoundPage />;
  if (state.kind === "locked") return <LockedFeature feature={feature} plan={state.plan} />;
  return <>{children}</>;
}
