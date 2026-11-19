import type { RangeKey } from "@myntup/api-types";

export const RANGE_KEYS = ["7d", "30d", "90d"] as const satisfies readonly RangeKey[];

export const RANGES: { value: RangeKey; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];
