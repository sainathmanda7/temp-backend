/**
 * Money axis with round steps and ONE unit for every tick:
 * ₹0 · ₹50K · ₹1L · ₹1.5L reads as two scales; ₹0 · ₹0.5L · ₹1L · ₹1.5L reads as one.
 */
const UNITS = [
  { div: 1e7, suffix: "Cr" },
  { div: 1e5, suffix: "L" },
  { div: 1e3, suffix: "K" },
  { div: 1, suffix: "" },
];

export function moneyAxis(maxPaise: number, targetTicks = 4) {
  const maxRupees = Math.max(1, maxPaise / 100);
  const rough = maxRupees / targetTicks;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
  const top = Math.ceil(maxRupees / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v * 100));

  // The unit is chosen by the largest tick, so every tick shares it.
  const unit = UNITS.find((u) => top >= u.div) ?? UNITS[UNITS.length - 1]!;
  const needs = (v: number) => [0, 1, 2].find((d) => Math.abs(Number(v.toFixed(d)) - v) < 1e-9) ?? 2;
  const decimals = Math.max(...ticks.map((t) => needs(t / 100 / unit.div)));
  const format = (paise: number) => {
    const value = paise / 100 / unit.div;
    return value === 0 ? "₹0" : `₹${value.toFixed(decimals)}${unit.suffix}`;
  };
  return { ticks, domain: [0, ticks[ticks.length - 1]!] as [number, number], format };
}
