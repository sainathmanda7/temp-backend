import type { ReactNode } from "react";
import { Logo } from "./Logo";

export function FullPageMessage({
  title,
  body,
  tone = "status",
  action,
}: {
  title: string;
  body?: string;
  tone?: "status" | "alert";
  action?: ReactNode;
}) {
  return (
    <div className="grid min-h-full place-items-center bg-linen px-6">
      <div role={tone} className="flex max-w-sm flex-col items-center text-center">
        <Logo />
        <p className="mt-6 font-display text-[20px] font-semibold text-ink">{title}</p>
        {body ? <p className="mt-2 text-[14px] text-muted">{body}</p> : null}
        {action ? <div className="mt-5">{action}</div> : null}
      </div>
    </div>
  );
}
