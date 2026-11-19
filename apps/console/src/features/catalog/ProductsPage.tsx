import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ProductList, ProductStatus } from "@myntup/api-types";
import {
  Badge,
  Card,
  cn,
  EmptyState,
  ErrorState,
  FilterTabs,
  PageHeader,
  Pagination,
  ProductThumb,
  Table,
  TableSkeleton,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@myntup/ui";
import { formatDate, formatMoney, formatNumber } from "@myntup/ui/format";
import { api } from "@/api/client";
import { SearchBox } from "@/lib/SearchBox";
import { pickOption, useUrlState } from "@/lib/useUrlState";

const TABS: { value: ProductStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "On sale" },
  { value: "draft", label: "Draft" },
  { value: "archived", label: "Archived" },
];
const STATUS_BADGE = {
  active: { label: "On sale", tone: "ok" },
  draft: { label: "Draft", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
} as const;

export function ProductsPage() {
  const { values, page, set } = useUrlState({ status: "all", search: "" });
  const status = pickOption(
    values.status,
    TABS.map((t) => t.value),
    "all",
  );
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["products", { status, search: values.search, page }],
    queryFn: ({ signal }) =>
      api<ProductList>("/products", { query: { status, search: values.search, page, pageSize: 25 }, signal }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title="Products" description="What your website and app sell. Prices include GST." />
      <Card>
        <div className="px-3 pt-1">
          <FilterTabs
            label="Product status"
            value={status}
            onChange={(v) => set({ status: v })}
            options={TABS.map((t) => ({ ...t, count: data?.counts[t.value] }))}
          />
        </div>
        <div className="px-5 py-3">
          <SearchBox
            label="Search products"
            placeholder="Name, category or SKU"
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
          <EmptyState title="No products match" body="Try a different name or SKU." />
        ) : (
          <div className={cn("transition-opacity", isPlaceholderData && "opacity-60")}>
            <Table>
              <THead>
                <tr>
                  <Th>Product</Th>
                  <Th>Status</Th>
                  <Th>Category</Th>
                  <Th align="right">Price</Th>
                  <Th align="right">Available</Th>
                  <Th align="right">Sold (30 days)</Th>
                  <Th>Updated</Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((p) => (
                  <Tr key={p.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <ProductThumb swatch={p.swatch} size={36} />
                        <div className="min-w-0">
                          <div className="max-w-[280px] truncate font-medium text-ink">{p.title}</div>
                          <div className="text-[12.5px] text-muted">
                            {p.variants.length > 1 ? (
                              `${p.variants.length} sizes`
                            ) : (
                              <span className="font-mono text-[12px]">{p.variants[0]?.sku}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={STATUS_BADGE[p.status].tone}>{STATUS_BADGE[p.status].label}</Badge>
                    </Td>
                    <Td className="text-muted">{p.category}</Td>
                    <Td align="right">
                      <span className="text-ink">{formatMoney(p.price)}</span>
                      {p.compareAtPrice ? (
                        <span className="ml-1.5 text-[12.5px] text-muted line-through">{formatMoney(p.compareAtPrice)}</span>
                      ) : null}
                    </Td>
                    <Td
                      align="right"
                      className={p.status === "active" && p.available === 0 ? "font-semibold text-bad" : "text-ink"}
                    >
                      {p.status === "active" && p.available === 0 ? "Sold out" : formatNumber(p.available)}
                    </Td>
                    <Td align="right" className="text-ink">
                      {formatNumber(p.unitsSold30d)}
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{formatDate(p.updatedAt)}</Td>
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
