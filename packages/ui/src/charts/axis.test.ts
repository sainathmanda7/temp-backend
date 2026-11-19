import { moneyAxis } from "./axis";

describe("moneyAxis", () => {
  it("uses round steps and one unit for every tick", () => {
    const axis = moneyAxis(17_500_000); // ₹1.75L
    expect(axis.ticks.map(axis.format)).toEqual(["₹0", "₹0.5L", "₹1.0L", "₹1.5L", "₹2.0L"]);
  });
  it("stays in thousands for smaller stores", () => {
    const axis = moneyAxis(4_200_000); // ₹42K
    expect(axis.ticks.map(axis.format)).toEqual(["₹0", "₹20K", "₹40K", "₹60K"]);
  });
  it("never rounds a tick into a wrong label", () => {
    for (const max of [9_000_000, 75_000, 95_000_000, 900_000_000, 123_456_789]) {
      const axis = moneyAxis(max);
      const labels = axis.ticks.map(axis.format);
      expect(new Set(labels).size, labels.join(" ")).toBe(labels.length);
      expect(axis.ticks.at(-1)!).toBeGreaterThanOrEqual(max);
    }
    const ninety = moneyAxis(9_000_000); // ₹90K peak
    expect(ninety.ticks.map(ninety.format)).toEqual(["₹0", "₹0.5L", "₹1.0L"]);
  });
  it("copes with an empty chart", () => {
    expect(moneyAxis(0).ticks.length).toBeGreaterThan(1);
  });
});
