import { useState, type ReactNode } from "react";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { cn } from "./cn";
import { formatNumber } from "./format";

/** Copies text; falls back to selecting it when the clipboard is unavailable. */
export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async (event) => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        } catch {
          const code = event.currentTarget.parentElement?.querySelector("code");
          if (code) window.getSelection()?.selectAllChildren(code);
        }
      }}
      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-semibold text-walnut hover:bg-linen"
    >
      {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
      {copied ? "Copied" : label}
    </button>
  );
}

/** A value developers copy: monospace, selectable, with a copy button. */
export function CodeValue({ value, className }: { value: string; className?: string }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2 rounded-md border border-sand bg-linen py-1 pr-1 pl-3", className)}>
      <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink">{value}</code>
      <CopyButton value={value} />
    </div>
  );
}

/** "2 of 3 storefronts" with a bar; turns amber near the limit and red over it. */
export function Meter({ label, used, max, unit }: { label: string; used: number; max: number | null; unit?: string }) {
  const ratio = max === null || max === 0 ? 0 : used / max;
  const over = max !== null && used > max;
  const near = !over && max !== null && max > 1 && ratio >= 0.8;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
        <span className="text-ink">{label}</span>
        <span className={cn("tabular", over ? "font-semibold text-bad" : "text-muted")}>
          {formatNumber(used)} {max === null ? "· unlimited" : `of ${formatNumber(max)}`}
          {unit ? ` ${unit}` : ""}
        </span>
      </div>
      {max !== null ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-linen" aria-hidden>
          <div
            className={cn("h-full rounded-full", over ? "bg-bad" : near ? "bg-warn" : "bg-walnut")}
            style={{ width: `${Math.min(100, ratio * 100)}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Label/value rows for detail panels. */
export function DataList({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-2.5 text-[13.5px]">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[76px_minmax(0,1fr)] gap-3">
          <dt className="text-muted">{r.label}</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere] text-ink">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
