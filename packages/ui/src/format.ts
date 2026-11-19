import type { Paise } from "@myntup/api-types";

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const rupeesPrecise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const integer = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Avoid "-₹0" and "-0.0%". */
const noNegativeZero = (n: number) => (Object.is(n, -0) || Math.abs(n) < 1e-9 ? 0 : n);

/** ₹4,82,350 — Indian digit grouping, whole rupees. */
export function formatMoney(paise: Paise, opts: { precise?: boolean } = {}): string {
  const value = opts.precise ? paise / 100 : Math.round(paise / 100);
  return (opts.precise ? rupeesPrecise : rupees).format(noNegativeZero(value));
}

const UNITS = [
  { div: 1e7, suffix: "Cr" },
  { div: 1e5, suffix: "L" },
  { div: 1e3, suffix: "K" },
] as const;

/**
 * ₹48K, ₹4.8L, ₹1.2Cr — compact Indian units for charts and tight spaces.
 * Rounds first, then picks the unit, so ₹99,950 reads "₹1L" (not "₹100K").
 */
export function formatMoneyCompact(paise: Paise): string {
  const r = paise / 100;
  const sign = r < 0 ? "-" : "";
  const a = Math.abs(r);
  const show = (n: number) => (n >= 10 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, ""));
  const roundedFor = (n: number) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

  for (let i = 0; i < UNITS.length; i++) {
    const { div, suffix } = UNITS[i]!;
    const value = roundedFor(a / div);
    const bigger = UNITS[i - 1];
    // Promote "₹100L" to "₹1Cr", "₹1000K" ... handled by checking the next unit up.
    if (value >= 1) {
      if (bigger && value * div >= bigger.div) {
        return `${sign}₹${show(Math.max(1, roundedFor(a / bigger.div)))}${bigger.suffix}`;
      }
      return `${sign}₹${show(value)}${suffix}`;
    }
  }
  const whole = Math.round(a);
  if (whole >= 1000) return `${sign}₹1K`;
  return `${noNegativeZero(whole) === 0 ? "" : sign}₹${whole}`;
}

const oneDecimal = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

/** 1,24,500 — whole numbers by default; `{ decimals: 1 }` keeps one decimal (0.6 stays 0.6). */
export function formatNumber(n: number, opts: { decimals?: 0 | 1 } = {}): string {
  return (opts.decimals === 1 ? oneDecimal : integer).format(noNegativeZero(n));
}

/** How long stock lasts, in words. Never says "0 days" while something is still on the shelf. */
export function formatDaysLeft(available: number, daysOfCover: number | null): string {
  if (available <= 0) return "Sold out";
  if (daysOfCover === null) return "Not selling";
  if (daysOfCover < 1) return "Under a day";
  return `${formatNumber(daysOfCover)} day${daysOfCover === 1 ? "" : "s"}`;
}

export function formatPercent(n: number, digits = 1): string {
  return `${noNegativeZero(Number(n.toFixed(digits))).toFixed(digits)}%`;
}

/** Change between two values in percent, or null when there is no baseline. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

const IST = "Asia/Kolkata";
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: IST });
const dayMonthTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: IST,
});
const fullDate = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: IST });

const valid = (iso: string) => Number.isFinite(Date.parse(iso));

export function formatDate(iso: string): string {
  return valid(iso) ? dayMonth.format(new Date(iso)) : "–";
}

export function formatDateTime(iso: string): string {
  return valid(iso) ? dayMonthTime.format(new Date(iso)) : "–";
}

export function formatLongDate(ms: number): string {
  return fullDate.format(new Date(ms));
}

/** "4 min ago", "3 h ago", "2 days ago", then a date. */
export function formatRelative(iso: string, now = Date.now()): string {
  if (!valid(iso)) return "–";
  const diff = Math.max(0, now - Date.parse(iso));
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? "" : "s"} ago`;
  return formatDate(iso);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}
