import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Insights } from "@myntup/api-types";
import { BlockSkeleton, Card, CardBody, CardHeader, cn, Delta, ErrorState, KpiStrip, PageHeader, Segmented } from "@myntup/ui";
import { BarList, ChartLegend, SalesTrendChart } from "@myntup/ui/charts";
import { formatMoney, formatNumber, formatPercent, plural } from "@myntup/ui/format";
import { api } from "@/api/client";
import { RANGE_KEYS, RANGES } from "@/lib/ranges";
import { PAYMENT_METHOD } from "@/features/orders/status";
import { pickOption, useUrlState } from "@/lib/useUrlState";

export function ReportsPage() {
  const { values, set } = useUrlState({ range: "30d" });
  const range = pickOption(values.range, RANGE_KEYS, "30d");
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["insights", range],
    queryFn: ({ signal }) => api<Insights>("/insights", { query: { range }, signal }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Reports"
        description="Net sales exclude cancelled, RTO, returned and test orders. Compared with the same number of days just before."
        actions={<Segmented label="Date range" value={range} onChange={(v) => set({ range: v })} options={RANGES} />}
      />
      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : !data ? (
        <div className="grid gap-5">
          <BlockSkeleton className="h-[106px]" />
          <BlockSkeleton className="h-[340px]" />
        </div>
      ) : (
        <div className={cn("grid gap-5 transition-opacity", isPlaceholderData && "opacity-60")} aria-busy={isPlaceholderData}>
          <KpiStrip
            items={[
              {
                label: "Net sales",
                value: formatMoney(data.netSales.value),
                delta: <Delta current={data.netSales.value} previous={data.netSales.previous} />,
              },
              {
                label: "New customers",
                value: formatNumber(data.newCustomers.value),
                delta: <Delta current={data.newCustomers.value} previous={data.newCustomers.previous} />,
              },
              {
                label: "Orders from returning buyers",
                value: formatPercent(data.repeatCustomerRate.value),
                delta: (
                  <Delta current={data.repeatCustomerRate.value} previous={data.repeatCustomerRate.previous} unit="points" />
                ),
              },
              {
                label: "Cash on delivery share",
                value: formatPercent(data.codShare.value),
                delta: <Delta current={data.codShare.value} previous={data.codShare.previous} goodWhen="down" unit="points" />,
              },
            ]}
          />

          <Card>
            <CardHeader
              title="Net sales by day"
              description={`${formatMoney(data.netSales.value)} from ${plural(data.orders.value, "order")}`}
              action={<ChartLegend />}
            />
            <CardBody className="pt-4">
              <SalesTrendChart data={data.daily} height={300} />
            </CardBody>
          </Card>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card>
              <CardHeader title="Top cities" description="By net sales" />
              <CardBody>
                <BarList
                  items={data.byCity.map((c) => ({
                    key: c.city,
                    label: c.city,
                    value: c.revenue,
                    detail: plural(c.orders, "order"),
                  }))}
                  format={formatMoney}
                />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Categories" description="Product sales after discounts" />
              <CardBody>
                <BarList
                  items={data.byCategory.map((c) => ({
                    key: c.category,
                    label: c.category,
                    value: c.revenue,
                    detail: `${formatNumber(c.units)} sold`,
                  }))}
                  format={formatMoney}
                />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="How people pay" description={`RTO rate ${formatPercent(data.rtoRate.value)} this period`} />
              <CardBody>
                <BarList
                  items={data.byPaymentMethod.map((m) => ({
                    key: m.method,
                    label: PAYMENT_METHOD[m.method],
                    value: m.revenue,
                    detail: plural(m.orders, "order"),
                  }))}
                  format={formatMoney}
                />
              </CardBody>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
