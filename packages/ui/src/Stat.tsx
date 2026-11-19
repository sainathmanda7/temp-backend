import type { ReactNode } from "react";
import { cn } from "./cn";
import { percentChange } from "./format";

/**
 * Change versus the previous period. `goodWhen` says which direction is good:
 * more sales is good, a higher RTO rate is bad.
 */
export function Delta({
  current,
  previous,
  goodWhen = "up",
  unit = "percent",
}: {
  current: number;
  previous: number;
  goodWhen?: "up" | "down";
  unit?: "percent" | "points";
}) {
  const change = unit === "points" ? current - previous : percentChange(current, previous);
  if (change === null) return <span className="text-[12px] text-muted">No earlier data</span>;
  const rounded = Math.abs(change) < 0.05 ? 0 : change;
  const isUp = rounded > 0;
  const isGood = rounded === 0 ? null : (isUp && goodWhen === "up") || (!isUp && goodWhen === "down");
  const amount = `${Math.abs(rounded).toFixed(1)}${unit === "points" ? " pts" : "%"}`;
  return (
    <span className={cn("text-[12px] font-semibold tabular", isGood === null ? "text-muted" : isGood ? "text-ok" : "text-bad")}>
      <span aria-hidden>{isUp ? "▲ " : rounded < 0 ? "▼ " : ""}</span>
      <span className="sr-only">{isUp ? "Up " : rounded < 0 ? "Down " : "No change "}</span>
      {rounded === 0 ? "No change" : amount}
      <span className="sr-only"> compared with the previous period</span>
    </span>
  );
}

export interface KpiItem {
  label: string;
  value: string;
  delta?: ReactNode;
  hint?: string;
}

/** One bordered strip, metrics divided by hairlines. Reads as a single summary, not four widgets. */
export function KpiStrip({ items, className }: { items: KpiItem[]; className?: string }) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 overflow-hidden rounded-lg border border-sand bg-card md:grid-cols-[repeat(var(--cols),minmax(0,1fr))]",
        className,
      )}
      style={{ ["--cols" as string]: items.length }}
    >
      {items.map((item, i) => (
        <div
          key={item.label}
          className={cn(
            "min-w-0 border-sand px-5 py-4",
            i % 2 === 1 && "border-l",
            i >= 2 && "border-t md:border-t-0",
            // An odd last item fills the row on phones instead of leaving a gap.
            i === items.length - 1 && i % 2 === 0 && "col-span-2 md:col-span-1",
            i > 0 && "md:border-l",
          )}
        >
          <dt className="text-[13px] text-muted">{item.label}</dt>
          <dd className="mt-1.5 font-display text-[20px] leading-none font-semibold tracking-[-0.02em] text-ink tabular sm:text-[24px]">
            {item.value}
          </dd>
          {item.delta || item.hint ? (
            <dd className="mt-2 flex flex-wrap items-center gap-x-2 text-[12px] text-muted">
              {item.delta}
              {item.hint ? <span>{item.hint}</span> : null}
            </dd>
          ) : null}
        </div>
      ))}
    </dl>
  );
}
