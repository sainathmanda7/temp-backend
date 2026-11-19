import { Link, useLocation, useNavigate } from "react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { OrderList, OrderStatusFilter } from "@myntup/api-types";
import {
  Badge,
  Card,
  Checkbox,
  cn,
  EmptyState,
  ErrorState,
  FilterTabs,
  PageHeader,
  Pagination,
  Table,
  TableSkeleton,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@myntup/ui";
import { formatDateTime, formatMoney } from "@myntup/ui/format";
import { api } from "@/api/client";
import { SearchBox } from "@/lib/SearchBox";
import { pickOption, useUrlState } from "@/lib/useUrlState";
import { ORDER_TAB_HINT, ORDER_TABS, orderBadge, PAYMENT_METHOD_SHORT, PAYMENT_STATUS } from "./status";

const PAGE_SIZE = 25;
const STATUSES = ORDER_TABS.map((t) => t.value);

export function OrdersPage() {
  const navigate = useNavigate();
  // Remembered so "← Orders" on the detail page returns to this exact tab, search and page.
  const fromList = { listSearch: useLocation().search };
  const { values, page, set } = useUrlState({ status: "all", search: "", test: "" });
  const status = pickOption<OrderStatusFilter>(values.status, STATUSES, "all");
  const includeTest = values.test === "1";

  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["orders", { status, search: values.search, includeTest, page, pageSize: PAGE_SIZE }],
    queryFn: ({ signal }) =>
      api<OrderList>("/orders", {
        query: { status, search: values.search, includeTest, page, pageSize: PAGE_SIZE },
        signal,
      }),
    placeholderData: keepPreviousData,
  });

  const hint = ORDER_TAB_HINT[status];

  return (
    <>
      <PageHeader title="Orders" description="Every order from your website and app." />

      <Card>
        <div className="px-3 pt-1">
          <FilterTabs
            label="Order status"
            value={status}
            onChange={(v) => set({ status: v })}
            options={ORDER_TABS.map((t) => ({ ...t, count: data?.counts[t.value] }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 px-5 py-3">
          <SearchBox
            label="Search orders"
            placeholder="Order number, customer, city, pincode or AWB"
            value={values.search}
            onChange={(search) => set({ search })}
            className="w-full sm:w-96"
          />
          <Checkbox
            label="Show test orders"
            checked={includeTest}
            onChange={(e) => set({ test: e.target.checked ? "1" : "" })}
            className="sm:ml-auto"
          />
        </div>
        {hint ? <p className="border-t border-sand bg-linen/60 px-5 py-2.5 text-[13px] text-muted">{hint}</p> : null}

        {error && !data ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : !data ? (
          <TableSkeleton />
        ) : data.items.length === 0 ? (
          <EmptyState
            title={values.search ? "No orders match your search" : "Nothing here right now"}
            body={
              values.search
                ? "Try an order number like LH-10432, a customer name or a pincode."
                : "Orders in this state will appear here."
            }
          />
        ) : (
          <div className={cn("transition-opacity", isPlaceholderData && "opacity-60")} aria-busy={isPlaceholderData}>
            {/* Phones: one card per order (packers work from their phones). */}
            <ul className="divide-y divide-sand border-t border-sand md:hidden">
              {data.items.map((o) => {
                const badge = orderBadge(o);
                return (
                  <li key={o.id}>
                    <Link to={`/orders/${o.id}`} state={fromList} className="grid gap-1 px-5 py-3.5 active:bg-linen">
                      <span className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-ink">
                          {o.number}
                          {o.isTest ? <span className="ml-2 text-[12px] font-normal text-muted">Test</span> : null}
                        </span>
                        <span className="font-semibold text-ink tabular">{formatMoney(o.total)}</span>
                      </span>
                      <span className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="min-w-0 truncate text-muted">
                          {o.customerName} · {o.city}
                        </span>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </span>
                      <span className="text-[12.5px] text-muted tabular">
                        {formatDateTime(o.placedAt)} · {PAYMENT_METHOD_SHORT[o.paymentMethod]} ·{" "}
                        {PAYMENT_STATUS[o.paymentStatus].label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Table wrapperClassName="hidden md:block">
              <THead>
                <tr>
                  <Th>Order</Th>
                  <Th>Placed</Th>
                  <Th>Customer</Th>
                  <Th>Status</Th>
                  <Th>Payment</Th>
                  <Th align="right">Items</Th>
                  <Th align="right">Total</Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((o) => {
                  const badge = orderBadge(o);
                  const pay = PAYMENT_STATUS[o.paymentStatus];
                  return (
                    <Tr key={o.id} interactive onClick={() => navigate(`/orders/${o.id}`, { state: fromList })}>
                      <Td>
                        <Link
                          to={`/orders/${o.id}`}
                          state={fromList}
                          onClick={(e) => e.stopPropagation()}
                          className="font-semibold whitespace-nowrap text-ink hover:text-walnut hover:underline"
                        >
                          {o.number}
                        </Link>
                        {o.isTest ? (
                          <Badge tone="neutral" className="ml-2">
                            Test
                          </Badge>
                        ) : null}
                      </Td>
                      <Td className="whitespace-nowrap text-muted tabular">{formatDateTime(o.placedAt)}</Td>
                      <Td>
                        <div className="max-w-[220px] truncate text-ink">{o.customerName}</div>
                        <div className="text-[12.5px] text-muted">{o.city}</div>
                      </Td>
                      <Td>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <span className="text-ink">{PAYMENT_METHOD_SHORT[o.paymentMethod]}</span>
                        <span
                          className={cn(
                            "ml-1.5 text-[12.5px]",
                            pay.tone === "bad" ? "text-bad" : pay.tone === "warn" ? "text-warn" : "text-muted",
                          )}
                        >
                          · {pay.label}
                        </span>
                      </Td>
                      <Td align="right" className="text-muted">
                        {o.itemCount}
                      </Td>
                      <Td align="right" className="font-semibold text-ink">
                        {formatMoney(o.total)}
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => set({ page: p })} />
          </div>
        )}
      </Card>
    </>
  );
}
