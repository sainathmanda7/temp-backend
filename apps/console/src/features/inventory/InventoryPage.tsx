import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { InventoryFilter, InventoryItem, InventoryList } from "@myntup/api-types";
import {
  Badge,
  Card,
  cn,
  EmptyState,
  ErrorState,
  FilterTabs,
  KpiStrip,
  PageHeader,
  Pagination,
  ProductThumb,
  Skeleton,
  Table,
  TableSkeleton,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@myntup/ui";
import { formatDaysLeft, formatMoney, formatNumber } from "@myntup/ui/format";
import { api } from "@/api/client";
import { SearchBox } from "@/lib/SearchBox";
import { pickOption, useUrlState } from "@/lib/useUrlState";

const TABS: { value: InventoryFilter; label: string; emphasis?: boolean }[] = [
  { value: "attention", label: "Needs restock", emphasis: true },
  { value: "out", label: "Sold out", emphasis: true },
  { value: "all", label: "All items" },
];

function coverBadge(i: InventoryItem) {
  if (i.available === 0) return <Badge tone="bad">Sold out</Badge>;
  if (i.available <= i.reorderPoint) return <Badge tone="warn">Low</Badge>;
  return <Badge tone="ok">In stock</Badge>;
}

export function InventoryPage() {
  const { values, page, set } = useUrlState({ filter: "attention", search: "" });
  const filter = pickOption(
    values.filter,
    TABS.map((t) => t.value),
    "attention",
  );
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["inventory", { filter, search: values.search, page }],
    queryFn: ({ signal }) =>
      api<InventoryList>("/inventory", { query: { filter, search: values.search, page, pageSize: 25 }, signal }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Stock at the Jaipur warehouse. “Available” is what’s on the shelf minus what unshipped orders have reserved."
      />

      {data ? (
        <KpiStrip
          className="mb-5"
          items={[
            { label: "Units on hand", value: formatNumber(data.totals.units) },
            { label: "Stock value at retail price", value: formatMoney(data.totals.value) },
            {
              label: "Need restocking",
              value: formatNumber(data.counts.attention),
              hint: `${formatNumber(data.counts.out)} sold out`,
            },
          ]}
        />
      ) : (
        <Skeleton className="mb-5 h-[92px]" />
      )}

      <Card>
        <div className="px-3 pt-1">
          <FilterTabs
            label="Stock filter"
            value={filter}
            onChange={(v) => set({ filter: v })}
            options={TABS.map((t) => ({ ...t, count: data?.counts[t.value] }))}
          />
        </div>
        <div className="px-5 py-3">
          <SearchBox
            label="Search stock"
            placeholder="Product or SKU"
            value={values.search}
            onChange={(search) => set({ search })}
            className="w-full sm:w-96"
          />
        </div>
        {error && !data ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : !data ? (
          <TableSkeleton />
        ) : data.items.length === 0 ? (
          <EmptyState
            title={filter === "all" ? "No items match" : "Nothing needs restocking"}
            body={
              filter === "all" ? "Try a different name or SKU." : "Items appear here when they drop to about a week of sales."
            }
          />
        ) : (
          <div className={cn("transition-opacity", isPlaceholderData && "opacity-60")}>
            <Table>
              <THead>
                <tr>
                  <Th>Item</Th>
                  <Th>SKU</Th>
                  <Th>Status</Th>
                  <Th align="right">On hand</Th>
                  <Th align="right">Reserved</Th>
                  <Th align="right">Available</Th>
                  <Th align="right">Sells per day</Th>
                  <Th align="right">Lasts</Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((i) => (
                  <Tr key={i.variantId}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <ProductThumb swatch={i.swatch} size={32} />
                        <div className="min-w-0">
                          <div className="max-w-[260px] truncate font-medium text-ink">{i.productTitle}</div>
                          {i.variantTitle ? <div className="text-[12.5px] text-muted">Size {i.variantTitle}</div> : null}
                        </div>
                      </div>
                    </Td>
                    <Td className="font-mono text-[12px] whitespace-nowrap text-muted">{i.sku}</Td>
                    <Td>{coverBadge(i)}</Td>
                    <Td align="right" className="text-ink">
                      {formatNumber(i.onHand)}
                    </Td>
                    <Td align="right" className="text-muted">
                      {formatNumber(i.reserved)}
                    </Td>
                    <Td align="right" className="font-semibold text-ink">
                      {formatNumber(i.available)}
                    </Td>
                    <Td align="right" className="text-muted">
                      {formatNumber(i.avgDailySales, { decimals: 1 })}
                    </Td>
                    <Td
                      align="right"
                      className={cn(
                        "whitespace-nowrap",
                        i.daysOfCover !== null && i.daysOfCover < 7 ? "font-semibold text-bad" : "text-ink",
                      )}
                    >
                      {formatDaysLeft(i.available, i.daysOfCover)}
                    </Td>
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
