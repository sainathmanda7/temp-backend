import { useCallback } from "react";
import type { FeatureKey, Permission } from "@myntup/api-types";
import { usePlans, useSession } from "@/session/SessionProvider";
import { can, canWrite, featureState } from "./access";

/** `const { feature, can, canWrite } = useAccess()` — what screens ask about access. */
export function useAccess() {
  const session = useSession();
  const { data: plans } = usePlans();
  return {
    feature: useCallback((key: FeatureKey) => featureState(session, key, plans), [session, plans]),
    can: useCallback((p: Permission) => can(session, p), [session]),
    canWrite: canWrite(session),
  };
}
