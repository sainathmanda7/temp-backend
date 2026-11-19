import type { ReactNode } from "react";
import { cn } from "./cn";
import { WarningCircleIcon } from "@phosphor-icons/react";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-linen", className)} />;
}

/** Placeholder rows while a table loads, so the layout does not jump. */
export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div role="status" className="divide-y divide-sand">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-11 items-center gap-4 px-5">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="h-3.5 w-16" />
        </div>
      ))}
    </div>
  );
}

export function BlockSkeleton({ className }: { className?: string }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-full w-full" />
    </div>
  );
}

/** One sentence on when data appears, one action. */
export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {body ? <p className="mt-1 max-w-[48ch] text-[13.5px] text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <WarningCircleIcon size={26} className="mb-2 text-bad" />
      <p className="text-[15px] font-semibold text-ink">This didn’t load</p>
      <p className="mt-1 max-w-[50ch] text-[13.5px] text-muted">{message}</p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="mt-4 text-[13.5px] font-semibold text-walnut hover:underline">
          Try again
        </button>
      ) : null}
    </div>
  );
}

/** A quiet, full-width notice inside a page. */
export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "bad"; children: ReactNode }) {
  return (
    <div
      role={tone === "bad" ? "alert" : "status"}
      className={cn(
        "rounded-md px-4 py-3 text-[13.5px]",
        tone === "info" && "bg-info-bg text-info",
        tone === "warn" && "bg-warn-bg text-warn",
        tone === "bad" && "bg-bad-bg text-bad",
      )}
    >
      {children}
    </div>
  );
}
