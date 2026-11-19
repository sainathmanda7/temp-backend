import { useId } from "react";
import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DailyPoint } from "@myntup/api-types";
import { formatDate, formatMoney, plural } from "../format";
import { moneyAxis } from "./axis";

const asDate = (d: string) => `${d}T06:30:00Z`; // noon IST, so the date never shifts

/**
 * This period's sales (solid walnut, soft fill) against the previous period
 * (dashed sage). The comparison is what makes a trend readable.
 */
export function SalesTrendChart({ data, height = 260 }: { data: DailyPoint[]; height?: number | string }) {
  const fillId = useId();
  const sparse = data.length < 3;
  const axis = moneyAxis(Math.max(0, ...data.map((d) => Math.max(d.sales, d.previousSales))));
  return (
    <div style={{ height }} className="w-full" role="img" aria-label={summary(data)}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--clay)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--clay)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--sand)" />
          <XAxis
            dataKey="date"
            tickFormatter={(d: string) => formatDate(asDate(d))}
            interval="preserveStartEnd"
            minTickGap={28}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11.5 }}
            dy={6}
          />
          <YAxis
            ticks={axis.ticks}
            domain={axis.domain}
            tickFormatter={axis.format}
            tickLine={false}
            axisLine={false}
            width={52}
            tick={{ fill: "var(--muted)", fontSize: 11.5 }}
          />
          <Tooltip
            cursor={{ stroke: "var(--sand-strong)", strokeWidth: 1 }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as DailyPoint | undefined;
              if (!active || !point) return null;
              return (
                <div className="rounded-md border border-sand bg-card px-3 py-2 text-[12.5px] shadow-pop">
                  <div className="font-semibold text-ink">{formatDate(asDate(point.date))}</div>
                  <div className="mt-1 text-ink tabular">
                    {formatMoney(point.sales)} · {plural(point.orders, "order")}
                  </div>
                  <div className="mt-0.5 text-muted tabular">{formatMoney(point.previousSales)} in the previous period</div>
                </div>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="previousSales"
            stroke="var(--sage)"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={sparse}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="sales"
            stroke="var(--walnut)"
            strokeWidth={2.2}
            fill={`url(#${fillId})`}
            dot={sparse ? { r: 3, fill: "var(--walnut)" } : false}
            activeDot={{ r: 4, fill: "var(--walnut)", stroke: "var(--card)", strokeWidth: 2 }}
            animationDuration={500}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function summary(data: DailyPoint[]) {
  const total = data.reduce((s, d) => s + d.sales, 0);
  const prev = data.reduce((s, d) => s + d.previousSales, 0);
  return `Sales chart: ${formatMoney(total)} over ${data.length} days, compared with ${formatMoney(prev)} in the previous period.`;
}

export function ChartLegend() {
  return (
    <div className="flex gap-4 text-[12px] text-muted" aria-hidden>
      <span className="inline-flex items-center gap-1.5">
        <svg width="14" height="4">
          <line x1="0" y1="2" x2="14" y2="2" stroke="var(--walnut)" strokeWidth="2.5" />
        </svg>
        This period
      </span>
      <span className="inline-flex items-center gap-1.5">
        <svg width="14" height="4">
          <line x1="0" y1="2" x2="14" y2="2" stroke="var(--sage)" strokeWidth="1.5" strokeDasharray="3 2" />
        </svg>
        Previous period
      </span>
    </div>
  );
}
