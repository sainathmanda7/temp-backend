import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { CustomerList, CustomerSegment } from "@myntup/api-types";
import {
  Avatar,
  Badge,
  Card,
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
  type Tone,
  Tr,
} from "@myntup/ui";
import { formatDate, formatMoney, formatNumber } from "@myntup/ui/format";
import { api } from "@/api/client";
import { useAccess } from "@/entitlements/useAccess";
import { SearchBox } from "@/lib/SearchBox";
import { pickOption, useUrlState } from "@/lib/useUrlState";

const TABS: { value: CustomerSegment | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "First order" },
  { value: "repeat", label: "Repeat" },
  { value: "loyal", label: "Loyal" },
  { value: "at_risk", label: "Haven’t returned" },
];
const SEGMENT: Record<CustomerSegment, { label: string; tone: Tone }> = {
  new: { label: "First order", tone: "info" },
  repeat: { label: "Repeat", tone: "ok" },
  loyal: { label: "Loyal", tone: "brand" },
  at_risk: { label: "Haven’t returned", tone: "warn" },
};
const HINT: Partial<Record<CustomerSegment | "all", string>> = {
  loyal: "Four or more orders. Worth a thank-you note or early access to new collections.",
  at_risk: "No order in 45 days. A WhatsApp message with something new often brings them back.",
};

export function CustomersPage() {
  const canSeePii = useAccess().can("customers.read_pii");
  const { values, page, set } = useUrlState({ segment: "all", search: "" });
  const segment = pickOption(
    values.segment,
    TABS.map((t) => t.value),
    "all",
  );
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["customers", { segment, search: values.search, page }],
    queryFn: ({ signal }) =>
      api<CustomerList>("/customers", { query: { segment, search: values.search, page, pageSize: 25 }, signal }),
    placeholderData: keepPreviousData,
  });
  const hint = HINT[segment];

  return (
    <>
      <PageHeader title="Customers" description="Everyone who has ordered from your website or app." />
      <Card>
        <div className="px-3 pt-1">
          <FilterTabs
            label="Customer group"
            value={segment}
            onChange={(v) => set({ segment: v })}
            options={TABS.map((t) => ({ ...t, count: data?.counts[t.value] }))}
          />
        </div>
        <div className="px-5 py-3">
          <SearchBox
            label="Search customers"
            placeholder={canSeePii ? "Name, city, email or phone" : "Name or city"}
            value={values.search}
            onChange={(search) => set({ search })}
            className="w-full sm:w-96"
          />
        </div>
        {hint ? <p className="border-t border-sand bg-linen/60 px-5 py-2.5 text-[13px] text-muted">{hint}</p> : null}
        {error && !data ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : !data ? (
          <TableSkeleton />
        ) : data.items.length === 0 ? (
          <EmptyState title="No customers match" body="Try a different name or city." />
        ) : (
          <div className={cn("transition-opacity", isPlaceholderData && "opacity-60")}>
            <Table>
              <THead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Group</Th>
                  <Th>City</Th>
                  <Th align="right">Orders</Th>
                  <Th align="right">Spent</Th>
                  <Th>Last order</Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((c) => (
                  <Tr key={c.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={c.name} size={30} />
                        <div className="min-w-0">
                          <div className="max-w-[240px] truncate font-medium text-ink">{c.name}</div>
                          <div className="max-w-[240px] truncate text-[12.5px] text-muted">{c.email}</div>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={SEGMENT[c.segment].tone}>{SEGMENT[c.segment].label}</Badge>
                    </Td>
                    <Td className="text-muted">{c.city}</Td>
                    <Td align="right" className="text-ink">
                      {formatNumber(c.ordersCount)}
                      {c.rtoCount > 0 ? (
                        <span className="ml-1.5 text-[12px] font-semibold text-bad">{c.rtoCount} RTO</span>
                      ) : null}
                    </Td>
                    <Td align="right" className="font-semibold text-ink">
                      {formatMoney(c.totalSpent)}
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{formatDate(c.lastOrderAt)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => set({ page: p })} />
          </div>
        )}
      </Card>
    </>
  );
}
