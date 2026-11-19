import type { ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "ok" | "warn" | "bad" | "info" | "brand";

const tones: Record<Tone, string> = {
  neutral: "border-sand bg-linen text-muted",
  ok: "border-transparent bg-ok-bg text-ok",
  warn: "border-transparent bg-warn-bg text-warn",
  bad: "border-transparent bg-bad-bg text-bad",
  info: "border-transparent bg-info-bg text-info",
  brand: "border-transparent bg-clay-soft text-walnut",
};

/**
 * Status pill — the only rounded-full element in the system.
 * Colour is never the only signal: the label always says the status.
 */
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5.5 items-center rounded-full border px-2 text-[12px] font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
