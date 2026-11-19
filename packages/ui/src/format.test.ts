import { describe, expect, it } from "vitest";
import {
  formatDaysLeft,
  formatNumber,
  formatMoney,
  formatMoneyCompact,
  formatPercent,
  formatRelative,
  initials,
  percentChange,
  plural,
} from "./format";

describe("formatMoney", () => {
  it("uses Indian digit grouping and whole rupees", () => {
    expect(formatMoney(48_235_000)).toBe("₹4,82,350");
  });
  it("shows paise when precise", () => {
    expect(formatMoney(12_345, { precise: true })).toBe("₹123.45");
  });
  it("never prints negative zero", () => {
    expect(formatMoney(-1)).toBe("₹0");
  });
});

describe("formatMoneyCompact", () => {
  it.each([
    [45_000, "₹450"],
    [99_960, "₹1K"],
    [4_800_000, "₹48K"],
    [48_235_000, "₹4.8L"],
    [9_995_000, "₹1L"], // ₹99,950 rounds up into lakhs
    [999_999_900, "₹1Cr"], // ₹99,99,999 rounds up into crores
    [1_250_000_000, "₹1.3Cr"],
    [-4_500_000, "-₹45K"],
    [-15_000_000, "-₹1.5L"],
    [0, "₹0"],
  ])("formats %i paise as %s", (paise, expected) => {
    expect(formatMoneyCompact(paise)).toBe(expected);
  });
});

describe("percentChange", () => {
  it("returns null without a baseline", () => {
    expect(percentChange(10, 0)).toBeNull();
  });
  it("computes growth", () => {
    expect(percentChange(112, 100)).toBeCloseTo(12);
  });
});

describe("formatPercent", () => {
  it("never prints -0.0%", () => {
    expect(formatPercent(-0.04)).toBe("0.0%");
  });
});

describe("formatRelative", () => {
  const now = Date.parse("2026-11-19T10:00:00Z");
  it("reads naturally", () => {
    expect(formatRelative("2026-11-19T09:56:00Z", now)).toBe("4 min ago");
    expect(formatRelative("2026-11-19T07:00:00Z", now)).toBe("3 h ago");
    expect(formatRelative("2026-11-17T10:00:00Z", now)).toBe("2 days ago");
  });
  it("does not throw on bad input", () => {
    expect(formatRelative("garbage", now)).toBe("–");
  });
});

describe("text helpers", () => {
  it("initials take the first two words", () => {
    expect(initials("Ananya Krishnan Rao")).toBe("AK");
  });
  it("plural picks the right noun", () => {
    expect(plural(1, "order")).toBe("1 order");
    expect(plural(1200, "order")).toBe("1,200 orders");
  });
});

describe("stock wording", () => {
  it("keeps a decimal when asked", () => {
    expect(formatNumber(0.6, { decimals: 1 })).toBe("0.6");
    expect(formatNumber(0.6)).toBe("1");
  });
  it("never says 0 days while stock remains", () => {
    expect(formatDaysLeft(1, 0)).toBe("Under a day");
    expect(formatDaysLeft(0, 0)).toBe("Sold out");
    expect(formatDaysLeft(5, null)).toBe("Not selling");
    expect(formatDaysLeft(9, 1)).toBe("1 day");
  });
});
