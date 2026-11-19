import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowLeftIcon } from "@phosphor-icons/react";

export function PageHeader({
  title,
  description,
  actions,
  back,
  meta,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
  /** Small items next to the title (badges). */
  meta?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back ? (
          <Link to={back.to} className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
            <ArrowLeftIcon size={14} /> {back.label}
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.02em] text-ink">{title}</h1>
          {meta}
        </div>
        {description ? <p className="mt-1 max-w-[70ch] text-[14px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
