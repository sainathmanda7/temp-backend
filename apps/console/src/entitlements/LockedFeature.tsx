import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircleIcon, LockSimpleIcon } from "@phosphor-icons/react";
import type { FeatureKey, PlanSummary } from "@myntup/api-types";
import { Badge, Button, ButtonLink, Card, PageHeader } from "@myntup/ui";
import { api } from "@/api/client";
import { useSession } from "@/session/SessionProvider";
import { FEATURE_INFO } from "./features";

/**
 * Shown instead of a page the brand's plan doesn't include. Calm, specific,
 * one action. Only people who handle billing are offered the upgrade; everyone
 * else is told who can turn it on.
 */
export function LockedFeature({ feature, plan }: { feature: FeatureKey; plan: PlanSummary | null }) {
  const session = useSession();
  const info = FEATURE_INFO[feature];
  const handlesBilling = session.permissions.includes("settings.billing");
  const [sent, setSent] = useState(false);
  const request = useMutation({
    mutationFn: () => api<void>("/upgrade-requests", { method: "POST", body: { feature, planId: plan?.id ?? null } }),
    onSuccess: () => setSent(true),
  });

  return (
    <>
      <PageHeader title={info.name} meta={plan ? <Badge tone="brand">{plan.name} plan</Badge> : null} />
      <Card className="max-w-2xl">
        <div className="grid gap-5 p-6 sm:p-8">
          <span className="grid size-10 place-items-center rounded-md bg-clay-soft text-walnut">
            <LockSimpleIcon size={20} weight="bold" />
          </span>
          <div>
            <h2 className="font-display text-[20px] font-semibold text-ink">
              {plan ? `${info.name} comes with the ${plan.name} plan` : `${info.name} isn’t part of your plan`}
            </h2>
            <p className="mt-2 max-w-[56ch] text-[14.5px] text-muted">{info.pitch}</p>
          </div>
          {info.points ? (
            <ul className="grid gap-2 text-[14px] text-ink">
              {info.points.map((p) => (
                <li key={p} className="flex gap-2.5">
                  <CheckCircleIcon size={18} className="mt-0.5 shrink-0 text-sage" />
                  {p}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center gap-3 border-t border-sand pt-5">
            {handlesBilling ? (
              sent ? (
                <p role="status" className="text-[14px] text-ink">
                  Thanks. We’ll get in touch within one working day to switch you over.
                </p>
              ) : (
                <>
                  <Button variant="primary" onClick={() => request.mutate()} disabled={request.isPending}>
                    {request.isPending ? "Sending…" : plan ? `Ask to move to ${plan.name}` : "Ask about this feature"}
                  </Button>
                  <ButtonLink to="/settings/plan" variant="ghost">
                    Compare plans
                  </ButtonLink>
                  {request.isError ? <p className="text-[13px] text-bad">That didn’t send. Try again.</p> : null}
                </>
              )
            ) : (
              <p className="text-[14px] text-muted">Ask {session.tenant.ownerName}, who manages your plan, to turn this on.</p>
            )}
          </div>
        </div>
      </Card>
    </>
  );
}
