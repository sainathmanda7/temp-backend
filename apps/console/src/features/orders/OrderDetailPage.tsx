import { useState } from "react";
import { useLocation, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Order, OrderAction, OrderEventKind } from "@myntup/api-types";
import {
  Badge,
  BlockSkeleton,
  Button,
  Card,
  CardBody,
  CardHeader,
  cn,
  DataList,
  Dialog,
  ErrorState,
  Notice,
  PageHeader,
  ProductThumb,
} from "@myntup/ui";
import { formatDateTime, formatMoney, plural } from "@myntup/ui/format";
import { api, isApiError, path } from "@/api/client";
import { NotFoundPage } from "@/app/NotFoundPage";
import { useAccess } from "@/entitlements/useAccess";
import { orderBadge, PAYMENT_METHOD, PAYMENT_STATUS } from "./status";

export function OrderDetailPage() {
  const { orderId = "" } = useParams();
  const listSearch = (useLocation().state as { listSearch?: string } | null)?.listSearch ?? "";
  const {
    data: order,
    error,
    refetch,
  } = useQuery({
    queryKey: ["order", orderId],
    queryFn: ({ signal }) => api<Order>(path`/orders/${orderId}`, { signal }),
  });

  if (isApiError(error, "not_found")) return <NotFoundPage />;
  if (error && !order) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (!order)
    return (
      <div className="grid gap-5">
        <BlockSkeleton className="h-16" />
        <BlockSkeleton className="h-[420px]" />
      </div>
    );

  const badge = orderBadge(order);
  return (
    <>
      <PageHeader
        back={{ to: `/orders${listSearch}`, label: "Orders" }}
        title={order.number}
        meta={
          <>
            <Badge tone={badge.tone}>{badge.label}</Badge>
            {order.isTest ? <Badge>Test order</Badge> : null}
          </>
        }
        description={`Placed ${formatDateTime(order.placedAt)} on ${order.storefrontName}`}
        actions={<OrderActions order={order} />}
      />

      {order.fulfillmentStatus === "ndr" && order.ndr ? (
        <div className="mb-5">
          <Notice tone="bad">
            <strong className="font-semibold">Delivery failed:</strong> {order.ndr.reason}. The courier has tried{" "}
            {plural(order.ndr.attempts, "time")}. Call {order.customer.name.split(" ")[0]} to confirm the address, then ask the
            courier to try again.
          </Notice>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 content-start gap-5">
          <Card>
            <CardHeader title="Items" description={plural(order.itemCount, "item")} />
            <CardBody className="px-0 pb-0">
              <ul className="divide-y divide-sand border-t border-sand">
                {order.lines.map((l) => (
                  <li key={l.variantId} className="flex items-center gap-4 px-5 py-3.5">
                    <ProductThumb swatch={l.swatch} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-medium text-ink sm:truncate">{l.title}</div>
                      <div className="text-[12.5px] text-muted">
                        {l.variantTitle ? `Size ${l.variantTitle} · ` : ""}
                        <span className="font-mono text-[12px]">{l.sku}</span>
                        <span className="hidden sm:inline">
                          {" "}
                          · HSN {l.hsn} · GST {l.gstRate}%
                        </span>
                      </div>
                      <div className="text-[12.5px] text-muted tabular sm:hidden">
                        {formatMoney(l.unitPrice)} × {l.quantity}
                      </div>
                    </div>
                    <div className="hidden text-right text-[13.5px] whitespace-nowrap text-muted tabular sm:block">
                      {formatMoney(l.unitPrice)} × {l.quantity}
                    </div>
                    <div className="text-right text-[14px] font-semibold text-ink tabular sm:w-24">{formatMoney(l.total)}</div>
                  </li>
                ))}
              </ul>
              <Totals order={order} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Timeline" />
            <CardBody>
              <Timeline events={order.events} />
            </CardBody>
          </Card>
        </div>

        <div className="grid content-start gap-5">
          <Card>
            <CardHeader title="Customer" />
            <CardBody>
              <DataList
                rows={[
                  { label: "Name", value: order.customer.name },
                  { label: "Phone", value: <span className="tabular">{order.customer.phone}</span> },
                  { label: "Email", value: order.customer.email },
                  {
                    label: "History",
                    value: (
                      <>
                        {plural(order.customer.ordersCount, "order")}
                        {order.customer.rtoCount > 0 ? (
                          <span className="ml-1.5 font-semibold text-bad">· {order.customer.rtoCount} RTO</span>
                        ) : null}
                      </>
                    ),
                  },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Shipping" />
            <CardBody>
              <address className="text-[13.5px] leading-relaxed text-ink not-italic">
                {order.shippingAddress.name}
                <br />
                {order.shippingAddress.line1}
                <br />
                {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}
              </address>
              {order.courier ? (
                <div className="mt-4 border-t border-sand pt-4">
                  <DataList
                    rows={[
                      { label: "Courier", value: order.courier },
                      { label: "AWB", value: <span className="font-mono text-[12.5px]">{order.awb}</span> },
                    ]}
                  />
                </div>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Payment" />
            <CardBody>
              <DataList
                rows={[
                  { label: "Method", value: PAYMENT_METHOD[order.paymentMethod] },
                  {
                    label: "Status",
                    value: (
                      <Badge tone={PAYMENT_STATUS[order.paymentStatus].tone}>{PAYMENT_STATUS[order.paymentStatus].label}</Badge>
                    ),
                  },
                  ...(order.paymentMethod === "cod"
                    ? [
                        {
                          label: "COD check",
                          value:
                            order.codVerification === "confirmed"
                              ? "Confirmed by buyer"
                              : order.codVerification === "pending"
                                ? "Waiting for buyer"
                                : "Not needed",
                        },
                      ]
                    : []),
                ]}
              />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}

function Totals({ order }: { order: Order }) {
  const { tax } = order;
  const rows: [string, string, string?][] = [
    ["Subtotal", formatMoney(order.subtotal)],
    ...(order.discount > 0
      ? [[`Discount${order.couponCode ? ` (${order.couponCode})` : ""}`, `−${formatMoney(order.discount)}`] as [string, string]]
      : []),
    ["Shipping", order.shipping === 0 ? "Free" : formatMoney(order.shipping)],
  ];
  const gst =
    tax.igst > 0
      ? `IGST ${formatMoney(tax.igst, { precise: true })}`
      : `CGST ${formatMoney(tax.cgst, { precise: true })} + SGST ${formatMoney(tax.sgst, { precise: true })}`;
  return (
    <div className="border-t border-sand bg-linen/50 px-5 py-4">
      <dl className="ml-auto grid max-w-xs gap-1.5 text-[13.5px]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-muted">{label}</dt>
            <dd className="text-ink tabular">{value}</dd>
          </div>
        ))}
        <div className="mt-1 flex justify-between gap-4 border-t border-sand pt-2.5 text-[15px] font-semibold">
          <dt className="text-ink">Total</dt>
          <dd className="text-ink tabular">{formatMoney(order.total)}</dd>
        </div>
        <div className="text-right text-[12px] text-muted">Includes {gst}</div>
      </dl>
    </div>
  );
}

const DOT: Partial<Record<OrderEventKind, string>> = {
  delivered: "bg-ok",
  paid: "bg-ok",
  ndr: "bg-bad",
  rto: "bg-bad",
  cancelled: "bg-muted",
  refunded: "bg-muted",
};

function Timeline({ events }: { events: Order["events"] }) {
  const newestFirst = [...events].reverse();
  return (
    <ol className="relative grid gap-4">
      {newestFirst.map((e, i) => (
        <li key={`${e.at}-${i}`} className="relative grid grid-cols-[16px_minmax(0,1fr)] gap-3">
          {i < newestFirst.length - 1 ? (
            <span aria-hidden className="absolute top-4 bottom-[-18px] left-[7px] w-px bg-sand" />
          ) : null}
          <span
            aria-hidden
            className={cn("mt-1.5 size-2.5 justify-self-center rounded-full ring-4 ring-card", DOT[e.kind] ?? "bg-walnut")}
          />
          <div>
            <p className="text-[13.5px] text-ink">{e.message}</p>
            <p className="text-[12px] text-muted tabular">{formatDateTime(e.at)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The next step for this order, plus cancel. Only what the role allows and the state permits. */
function OrderActions({ order }: { order: Order }) {
  const access = useAccess();
  const queryClient = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const mutation = useMutation({
    mutationFn: (action: OrderAction) => api<Order>(path`/orders/${order.id}/actions`, { method: "POST", body: { action } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["order", order.id], next);
      setConfirmCancel(false);
      // Counts, lists and Home tasks all changed.
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      for (const key of ["inventory", "products", "insights", "customers"])
        void queryClient.invalidateQueries({ queryKey: [key] });
    },
  });

  if (!access.canWrite) return null;
  const fulfil = access.can("orders.fulfill");
  const open = order.fulfillmentStatus === "unfulfilled" || order.fulfillmentStatus === "packed";
  const next: { action: OrderAction; label: string } | null =
    order.fulfillmentStatus === "unfulfilled" && order.codVerification === "pending"
      ? { action: "confirm_cod", label: "Mark COD confirmed" }
      : order.fulfillmentStatus === "unfulfilled"
        ? { action: "pack", label: "Mark as packed" }
        : order.fulfillmentStatus === "packed"
          ? { action: "ship", label: "Hand to courier" }
          : null;

  return (
    <>
      {mutation.isError && !confirmCancel ? (
        <span role="alert" className="text-[13px] text-bad">
          {mutation.error.message}
        </span>
      ) : null}
      {open && access.can("orders.cancel") ? (
        <Button
          variant="danger"
          onClick={() => {
            mutation.reset();
            setConfirmCancel(true);
          }}
        >
          Cancel order
        </Button>
      ) : null}
      {next && fulfil ? (
        <Button variant="primary" onClick={() => mutation.mutate(next.action)} disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : next.label}
        </Button>
      ) : null}

      <Dialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={`Cancel ${order.number}?`}
        description={
          order.paymentMethod === "cod"
            ? "The buyer won’t be charged. Reserved stock goes back on sale."
            : `${formatMoney(order.total)} will be refunded to the buyer’s original payment method. Reserved stock goes back on sale.`
        }
        footer={
          <>
            <Button onClick={() => setConfirmCancel(false)}>Keep order</Button>
            <Button variant="primary" onClick={() => mutation.mutate("cancel")} disabled={mutation.isPending}>
              {mutation.isPending ? "Cancelling…" : "Cancel order"}
            </Button>
          </>
        }
      >
        {mutation.isError ? <Notice tone="bad">{mutation.error.message}</Notice> : null}
      </Dialog>
    </>
  );
}
