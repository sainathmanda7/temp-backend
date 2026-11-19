import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "./cn";

/** Tables scroll sideways inside their own box on small screens; the page never does. */
export function Table({
  className,
  wrapperClassName,
  ...rest
}: HTMLAttributes<HTMLTableElement> & {
  /** Classes for the scrolling box around the table, e.g. to hide it on phones. */ wrapperClassName?: string;
}) {
  return (
    <div className={cn("overflow-x-auto", wrapperClassName)}>
      <table className={cn("w-full border-collapse text-left text-[13.5px]", className)} {...rest} />
    </div>
  );
}

export function THead(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} />;
}

export function TBody(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...props} />;
}

type Align = "left" | "right";

export function Th({ className, align = "left", ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  return (
    <th
      scope="col"
      className={cn(
        "h-9 border-b border-sand bg-linen px-3 text-[12px] font-semibold whitespace-nowrap text-muted first:pl-5 last:pr-5",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
      {...rest}
    />
  );
}

/**
 * Rows can be clickable for mouse users; keyboard users reach the same place
 * through the link in the first cell (rows themselves are not focusable).
 */
export function Tr({ className, interactive, ...rest }: HTMLAttributes<HTMLTableRowElement> & { interactive?: boolean }) {
  return (
    <tr
      className={cn(
        "border-b border-sand last:border-b-0",
        interactive && "cursor-pointer transition-colors hover:bg-linen",
        className,
      )}
      {...rest}
    />
  );
}

export function Td({ className, align = "left", ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  return (
    <td
      className={cn(
        "h-11 px-3 align-middle first:pl-5 last:pr-5",
        align === "right" ? "text-right tabular" : "text-left",
        className,
      )}
      {...rest}
    />
  );
}
