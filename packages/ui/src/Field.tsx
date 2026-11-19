import type { ComponentProps, ReactNode } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { cn } from "./cn";

const inputBase =
  "h-9 w-full rounded-md border border-line-input bg-card px-3 text-[14px] text-ink placeholder:text-muted transition-colors hover:border-ink focus-visible:border-walnut";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn(inputBase, className)} {...rest} />;
}

export function TextArea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputBase, "h-auto min-h-20 py-2 leading-relaxed", className)} {...rest} />;
}

export function SearchInput({ className, label, ...rest }: ComponentProps<"input"> & { label: string }) {
  return (
    <label className={cn("relative block", className)}>
      <span className="sr-only">{label}</span>
      <MagnifyingGlassIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input type="search" className={cn(inputBase, "pl-9")} {...rest} />
    </label>
  );
}

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  htmlFor: string;
}) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint ? <p className="text-[12.5px] text-muted">{hint}</p> : null}
    </div>
  );
}

export function Checkbox({ label, className, ...rest }: Omit<ComponentProps<"input">, "type"> & { label: ReactNode }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2 text-[13.5px] text-ink", className)}>
      <input type="checkbox" className="size-4 rounded-sm accent-[var(--walnut)]" {...rest} />
      {label}
    </label>
  );
}
