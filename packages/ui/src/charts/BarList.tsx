import type { ReactNode } from "react";

/**
 * Ranked horizontal bars (top cities, categories). Plain HTML instead of a
 * chart library: labels stay crisp, it wraps on phones, and it is accessible.
 */
export function BarList({
  items,
  format,
  emphasizeFirst = true,
}: {
  items: { key: string; label: ReactNode; value: number; detail?: string }[];
  format: (value: number) => string;
  emphasizeFirst?: boolean;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="grid gap-3">
      {items.map((item, index) => (
        <li key={item.key} className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
            <span className="min-w-0 truncate text-ink">{item.label}</span>
            <span className="shrink-0 font-semibold text-ink tabular">
              {format(item.value)}
              {item.detail ? <span className="ml-2 font-normal text-muted">{item.detail}</span> : null}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-linen">
            <div
              className={index === 0 && emphasizeFirst ? "h-full rounded-full bg-walnut" : "h-full rounded-full bg-clay"}
              style={{ width: `${(item.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
