import type { CodVerification, FulfillmentStatus, OrderStatusFilter, PaymentMethod, PaymentStatus } from "@myntup/api-types";
import type { Tone } from "@myntup/ui";

/** One vocabulary for order states, used by every screen. Plain words, no courier jargon. */
export const FULFILLMENT: Record<FulfillmentStatus, { label: string; tone: Tone }> = {
  unfulfilled: { label: "To pack", tone: "warn" },
  packed: { label: "Packed", tone: "info" },
  shipped: { label: "Shipped", tone: "info" },
  out_for_delivery: { label: "Out for delivery", tone: "info" },
  ndr: { label: "Delivery failed", tone: "bad" },
  delivered: { label: "Delivered", tone: "ok" },
  rto: { label: "Returning (RTO)", tone: "bad" },
  returned: { label: "Returned", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  paid: { label: "Paid", tone: "ok" },
  pending: { label: "Pending", tone: "warn" },
  refunded: { label: "Refunded", tone: "neutral" },
  voided: { label: "Not collected", tone: "neutral" },
  failed: { label: "Failed", tone: "bad" },
};

export const PAYMENT_METHOD: Record<PaymentMethod, string> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Net banking",
  cod: "Cash on delivery",
};

export const PAYMENT_METHOD_SHORT: Record<PaymentMethod, string> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Net banking",
  cod: "COD",
};

/** For unshipped COD orders, the state that matters is whether the buyer confirmed. */
export function orderBadge(o: { fulfillmentStatus: FulfillmentStatus; codVerification: CodVerification }) {
  if (o.fulfillmentStatus === "unfulfilled" && o.codVerification === "pending")
    return { label: "Confirm COD", tone: "warn" as Tone };
  return FULFILLMENT[o.fulfillmentStatus];
}

export const ORDER_TABS: { value: OrderStatusFilter; label: string; emphasis?: boolean }[] = [
  { value: "all", label: "All" },
  { value: "to_confirm", label: "To confirm", emphasis: true },
  { value: "to_pack", label: "To pack", emphasis: true },
  { value: "to_ship", label: "To ship", emphasis: true },
  { value: "in_transit", label: "In transit" },
  { value: "ndr", label: "Delivery failed", emphasis: true },
  { value: "delivered", label: "Delivered" },
  { value: "rto", label: "RTO" },
  { value: "returns", label: "Returns" },
  { value: "cancelled", label: "Cancelled" },
];

export const ORDER_TAB_HINT: Partial<Record<OrderStatusFilter, string>> = {
  to_confirm: "Cash-on-delivery orders the buyer hasn’t confirmed yet. Confirming first cuts RTO.",
  to_pack: "Paid or confirmed orders waiting to be packed. Oldest first is fairest.",
  to_ship: "Packed and waiting for the courier to pick up.",
  ndr: "The courier couldn’t deliver. Call the buyer, then ask the courier to try again or return it.",
  rto: "Orders the courier is bringing back to you. COD orders here were never paid.",
};
