import { Link } from "react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRightIcon, CheckCircleIcon } from "@phosphor-icons/react";
import type { HomeSales, HomeSummary, RangeKey, Task } from "@myntup/api-types";
import {
  BlockSkeleton,
  Card,
  CardBody,
  CardHeader,
  cn,
  Delta,
  ErrorState,
  KpiStrip,
  PageHeader,
  ProductThumb,
  Segmented,
} from "@myntup/ui";
import { ChartLegend, SalesTrendChart } from "@myntup/ui/charts";
import { formatMoney, formatNumber, formatPercent, formatRelative } from "@myntup/ui/format";
import { api } from "@/api/client";
import { useAccess } from "@/entitlements/useAccess";
import { RANGE_KEYS, RANGES } from "@/lib/ranges";
import { pickOption, useUrlState } from "@/lib/useUrlState";
import { useSession } from "@/session/SessionProvider";

export function HomePage() {
  const session = useSession();
  // Packers and support staff get the to-do list. Sales figures are for people who can read
  // reports; the server leaves them out of the response for everyone else (sales: null).
  const canSeeSales = useAccess().can("insights.read");
  const { values, set } = useUrlState({ range: "30d" });
  const range = pickOption(values.range, RANGE_KEYS, "30d");
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["home", range],
    queryFn: ({ signal }) => api<HomeSummary>("/home", { query: { range }, signal }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title={session.tenant.name}
        description={data?.lastOrderAt ? `Last order ${formatRelative(data.lastOrderAt)}` : "Your store at a glance"}
        actions={
          canSeeSales && <Segmented label="Date range" value={range} onChange={(v) => set({ range: v })} options={RANGES} />
        }
      />

      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : !data ? (
        <div className="grid gap-5">
          <BlockSkeleton className="h-[106px]" />
          <BlockSkeleton className="h-[360px]" />
        </div>
      ) : (
        <div className={cn("grid gap-5 transition-opacity", isPlaceholderData && "opacity-60")} aria-busy={isPlaceholderData}>
          {data.sales ? <SalesOverview sales={data.sales} tasks={data.tasks} range={range} /> : <TaskList tasks={data.tasks} />}
        </div>
      )}
    </>
  );
}

function SalesOverview({ sales, tasks, range }: { sales: HomeSales; tasks: Task[]; range: RangeKey }) {
  const access = useAccess();
  return (
    <>
      <KpiStrip
        items={[
          {
            label: "Net sales",
            value: formatMoney(sales.netSales.value),
            delta: <Delta current={sales.netSales.value} previous={sales.netSales.previous} />,
          },
          {
            label: "Orders",
            value: formatNumber(sales.orders.value),
            delta: <Delta current={sales.orders.value} previous={sales.orders.previous} />,
          },
          {
            label: "Average order",
            value: formatMoney(sales.averageOrderValue.value),
            delta: <Delta current={sales.averageOrderValue.value} previous={sales.averageOrderValue.previous} />,
          },
          {
            label: "RTO rate",
            value: formatPercent(sales.rtoRate.value),
            delta: <Delta current={sales.rtoRate.value} previous={sales.rtoRate.previous} goodWhen="down" unit="points" />,
          },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="flex flex-col">
          <CardHeader
            title="Sales"
            description="Net sales each day, against the same days in the previous period"
            action={<ChartLegend />}
          />
          <CardBody className="min-h-[300px] flex-1 pt-4">
            <SalesTrendChart data={sales.daily} height="100%" />
          </CardBody>
        </Card>
        <TaskList tasks={tasks} />
      </div>

      <Card>
        <CardHeader
          title="Best sellers"
          description="Ranked by sales in this period"
          action={
            access.feature("insights.reports").kind === "available" ? (
              <Link to={`/reports?range=${range}`} className="text-[13px] font-semibold text-walnut hover:underline">
                Open reports
              </Link>
            ) : null
          }
        />
        <CardBody>
          {sales.topProducts.length === 0 ? (
            <p className="py-6 text-center text-[13.5px] text-muted">No sales in this period yet.</p>
          ) : (
            <ol className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {sales.topProducts.map((p, i) => (
                <li key={p.productId} className="flex items-center gap-3">
                  <span className="w-4 text-[12.5px] font-semibold text-muted tabular">{i + 1}</span>
                  <ProductThumb swatch={p.swatch} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-ink">{p.title}</span>
                    <span className="text-[12.5px] text-muted tabular">{formatNumber(p.units)} sold</span>
                  </span>
                  <span className="text-[14px] font-semibold text-ink tabular">{formatMoney(p.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>
    </>
  );
}

const TONE_DOT: Record<Task["tone"], string> = { warn: "bg-warn", bad: "bg-bad", info: "bg-info" };

/** The server already filtered tasks to what this person can act on. */
function TaskList({ tasks: visible }: { tasks: Task[] }) {
  return (
    <Card>
      <CardHeader title="Needs attention" description="Work waiting on your team right now" />
      <CardBody className="px-2 pt-2 pb-2">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <CheckCircleIcon size={26} className="text-ok" />
            <p className="text-[14px] font-semibold text-ink">All caught up</p>
            <p className="text-[13px] text-muted">New orders and stock warnings will show up here.</p>
          </div>
        ) : (
          <ul>
            {visible.map((t) => (
              <li key={t.id}>
                <Link
                  to={t.href}
                  className="group flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-linen"
                >
                  <span aria-hidden className={cn("size-2 shrink-0 rounded-full", TONE_DOT[t.tone])} />
                  <span className="w-9 shrink-0 font-display text-[18px] font-semibold text-ink tabular">
                    {formatNumber(t.count)}
                  </span>
                  <span className="min-w-0 flex-1 text-[13.5px] text-ink">{t.label}</span>
                  <ArrowRightIcon
                    size={16}
                    className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
