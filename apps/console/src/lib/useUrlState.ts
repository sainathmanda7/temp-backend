import { useCallback } from "react";
import { useSearchParams } from "react-router";

/**
 * Filters, search and page live in the URL (?status=to_pack&page=2), not in
 * component state. Refresh keeps your place, Back works, and a link to a
 * filtered list can be sent to a colleague.
 */
export function useUrlState<T extends Record<string, string>>(defaults: T) {
  const [params, setParams] = useSearchParams();

  const values = Object.fromEntries(Object.entries(defaults).map(([k, d]) => [k, params.get(k) ?? d])) as T;
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);

  const set = useCallback(
    (patch: Partial<T> & { page?: number }) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            const isDefault = k === "page" ? v === 1 : v === defaults[k];
            if (v === undefined || v === "" || isDefault) next.delete(k);
            else next.set(k, String(v));
          }
          // Changing a filter starts again from page 1.
          if (!("page" in patch)) next.delete("page");
          return next;
        },
        { replace: true },
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setParams, JSON.stringify(defaults)],
  );

  return { values, page, set };
}

/** Narrows an untrusted URL value to one of the allowed options. */
export function pickOption<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}
