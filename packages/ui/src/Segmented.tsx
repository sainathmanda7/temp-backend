import { ToggleGroup } from "radix-ui";
import { cn } from "./cn";
import { formatNumber } from "./format";

/**
 * A few mutually exclusive choices (date range). Radix gives keyboard arrows
 * and screen-reader semantics. No overflow clipping, so focus rings show.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string;
  className?: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      aria-label={label}
      className={cn("inline-flex rounded-md border border-sand-strong bg-card p-0.5", className)}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          className="inline-flex h-7 items-center rounded-[6px] px-3 text-[13px] font-medium whitespace-nowrap text-muted transition-colors hover:text-ink data-[state=on]:bg-ink data-[state=on]:text-paper"
        >
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

/**
 * Underlined filter tabs with counts (order statuses). Scrolls sideways on
 * phones; focus rings are drawn inside each tab so the scroll box never clips them.
 */
export function FilterTabs<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; count?: number; emphasis?: boolean }[];
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="-mx-1 flex overflow-x-auto border-b border-sand px-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative inline-flex h-10 shrink-0 items-center gap-1.5 px-3 text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-offset-[-3px]",
              active ? "font-semibold text-ink" : "text-muted hover:text-ink",
            )}
          >
            {o.label}
            {o.count !== undefined ? (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[11.5px] font-semibold tabular",
                  o.emphasis && o.count > 0 ? "bg-warn-bg text-warn" : "bg-linen text-muted",
                )}
              >
                {formatNumber(o.count)}
              </span>
            ) : null}
            {active ? <span aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-walnut" /> : null}
          </button>
        );
      })}
    </div>
  );
}
