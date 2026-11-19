import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { formatNumber } from "./format";
import { Button } from "./Button";

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const size = Math.max(1, pageSize);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), pages);
  const from = total === 0 ? 0 : (current - 1) * size + 1;
  const to = Math.min(total, current * size);
  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between gap-3 border-t border-sand px-5 py-2.5 text-[13px] text-muted"
    >
      <span className="tabular">
        {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
      </span>
      <div className="flex gap-2">
        <Button size="sm" disabled={current <= 1} onClick={() => onPage(current - 1)} aria-label="Previous page">
          <CaretLeftIcon size={14} />
        </Button>
        <Button size="sm" disabled={current >= pages} onClick={() => onPage(current + 1)} aria-label="Next page">
          <CaretRightIcon size={14} />
        </Button>
      </div>
    </nav>
  );
}
