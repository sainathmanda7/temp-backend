import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckIcon, MinusIcon } from "@phosphor-icons/react";
import type { FeatureKey, LimitKey, Plan } from "@myntup/api-types";
import { Badge, BlockSkeleton, Button, Card, CardBody, CardHeader, cn, ErrorState, Meter, Notice, PageHeader } from "@myntup/ui";
import { formatDate, formatMoney, formatNumber } from "@myntup/ui/format";
import { api } from "@/api/client";
import { FEATURE_INFO } from "@/entitlements/features";
import { usePlans, useSession } from "@/session/SessionProvider";

const LIMIT_LABEL: Record<LimitKey, string> = {
  staff_seats: "Team members",
  storefronts: "Storefronts (websites and apps)",
  locations: "Stock locations",
  ai_questions: "AI questions a month",
};

const STATUS: Record<string, string> = {
  trialing: "Free trial",
  active: "Active",
  past_due: "Payment due",
  read_only: "Read only",
};

export function PlanPage() {
  const session = useSession();
  const { data: plans, error, refetch } = usePlans();
  const [requested, setRequested] = useState<string | null>(null);
  const request = useMutation({
    mutationFn: (planId: string) => api<void>("/upgrade-requests", { method: "POST", body: { planId, feature: null } }),
    onSuccess: (_, planId) => setRequested(planId),
  });
  const { access } = session;
  const current = plans?.find((p) => p.id === access.plan.id);

  return (
    <>
      <PageHeader title="Plan & billing" description="What your plan includes and how much of it you’re using." />

      <div className="grid gap-5">
        <Card>
          <CardHeader
            title={`${access.plan.name} plan`}
            description={current ? `${formatMoney(current.pricePerMonth)} a month + GST` : undefined}
            action={
              <Badge tone={access.status === "active" || access.status === "trialing" ? "ok" : "warn"}>
                {STATUS[access.status]}
              </Badge>
            }
          />
          <CardBody className="grid gap-5">
            {access.trialEndsAt ? <Notice>Your free trial ends on {formatDate(access.trialEndsAt)}.</Notice> : null}
            <div className="grid gap-5 sm:grid-cols-2">
              {(Object.keys(LIMIT_LABEL) as LimitKey[]).map((key) => {
                const u = access.limits[key];
                if (!u || u.max === 0) return null;
                return <Meter key={key} label={LIMIT_LABEL[key]} used={u.used} max={u.max} />;
              })}
            </div>
          </CardBody>
        </Card>

        {requested ? (
          <Notice>
            Thanks. We’ll call you within one working day to move you to the {plans?.find((p) => p.id === requested)?.name} plan.
          </Notice>
        ) : null}
        {request.isError ? <Notice tone="bad">{request.error.message}</Notice> : null}

        {error && !plans ? (
          <Card>
            <ErrorState error={error} onRetry={() => refetch()} />
          </Card>
        ) : !plans ? (
          <BlockSkeleton className="h-96" />
        ) : (
          <Comparison
            plans={plans}
            currentId={access.plan.id}
            pending={request.isPending ? request.variables : null}
            requested={requested}
            onRequest={(id) => request.mutate(id)}
          />
        )}
      </div>
    </>
  );
}

const ROWS: FeatureKey[] = [
  "orders",
  "catalog",
  "inventory",
  "customers",
  "storefront.api",
  "insights.reports",
  "ai.assistant",
  "webhooks",
  "ai.search",
  "team.custom_roles",
  "channels.marketplaces",
  "inventory.multi_location",
];

function Comparison({
  plans,
  currentId,
  pending,
  requested,
  onRequest,
}: {
  plans: Plan[];
  currentId: string;
  pending: string | null | undefined;
  requested: string | null;
  onRequest: (id: string) => void;
}) {
  return (
    <Card>
      <CardHeader
        title="Compare plans"
        description="Prices are per brand, per month, before GST. Switching never deletes your data."
      />
      <CardBody className="overflow-x-auto px-0 pb-0">
        <table className="w-full min-w-[640px] border-collapse text-[13.5px]">
          <thead>
            <tr>
              <th scope="col" className="w-[34%] px-5 pb-4 text-left align-top font-normal text-muted">
                <span className="sr-only">Feature</span>
              </th>
              {plans.map((p) => (
                <th
                  key={p.id}
                  scope="col"
                  className={cn("px-4 pb-4 text-left align-top font-normal", p.id === currentId && "bg-linen")}
                >
                  <div className="pt-4 font-display text-[17px] font-semibold text-ink">{p.name}</div>
                  <div className="mt-0.5 text-ink tabular">
                    <span className="text-[18px] font-semibold">{formatMoney(p.pricePerMonth)}</span>
                    <span className="text-muted"> / month</span>
                  </div>
                  <p className="mt-1 min-h-[58px] max-w-[24ch] text-[12.5px] text-muted">{p.tagline}</p>
                  <div className="mt-3">
                    {p.id === currentId ? (
                      <Badge tone="brand">Your plan</Badge>
                    ) : requested === p.id ? (
                      <Badge tone="ok">Requested</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant={
                          p.pricePerMonth > (plans.find((x) => x.id === currentId)?.pricePerMonth ?? 0) ? "primary" : "secondary"
                        }
                        disabled={pending === p.id}
                        onClick={() => onRequest(p.id)}
                      >
                        {pending === p.id ? "Sending…" : `Switch to ${p.name}`}
                      </Button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(Object.keys(LIMIT_LABEL) as LimitKey[]).map((key) => (
              <tr key={key} className="border-t border-sand">
                <th scope="row" className="px-5 py-2.5 text-left font-normal text-ink">
                  {LIMIT_LABEL[key]}
                </th>
                {plans.map((p) => {
                  const v = p.limits[key];
                  return (
                    <td key={p.id} className={cn("px-4 py-2.5 text-ink tabular", p.id === currentId && "bg-linen")}>
                      {v === null ? "Unlimited" : v === 0 ? <span className="text-muted">–</span> : formatNumber(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
            {ROWS.map((f) => (
              <tr key={f} className="border-t border-sand">
                <th scope="row" className="px-5 py-2.5 text-left font-normal text-ink">
                  {FEATURE_INFO[f].name}
                </th>
                {plans.map((p) => (
                  <td key={p.id} className={cn("px-4 py-2.5", p.id === currentId && "bg-linen")}>
                    {p.features.includes(f) ? (
                      <CheckIcon
                        size={16}
                        weight="bold"
                        className="text-ok"
                        aria-label="Included"
                        aria-hidden={false}
                        role="img"
                      />
                    ) : (
                      <MinusIcon
                        size={16}
                        className="text-sand-strong"
                        aria-label="Not included"
                        aria-hidden={false}
                        role="img"
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardBody>
    </Card>
  );
}
