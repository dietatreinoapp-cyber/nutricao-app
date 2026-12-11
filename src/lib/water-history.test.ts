import { describe, expect, it } from "vitest";
import { buildWaterBars, formatWaterChartYTick, waterChartYMaxMl, waterChartYTicks, waterMonthTickStep } from "./water-history";

const today = new Date(2026, 10, 18);

describe("water history axis labels", () => {
  it("keeps at least three weekly bars between month labels", () => {
    const bars = buildWaterBars([], "semana", today);
    const ticks = bars.map((bar, index) => bar.tick ? index : -1).filter((index) => index >= 0);
    expect(ticks.length).toBeGreaterThan(1);
    for (let i = 1; i < ticks.length; i++) expect(ticks[i]! - ticks[i - 1]!).toBeGreaterThanOrEqual(3);
  });

  it("uses every other month label on a narrow monthly chart", () => {
    const bars = buildWaterBars([], "mes", today, waterMonthTickStep(320));
    expect(bars).toHaveLength(12);
    expect(bars.filter((bar) => bar.tick)).toHaveLength(6);
    expect(bars.filter((bar) => bar.tick).map((bar) => bar.label)).toEqual(["Dez/25", "Fev", "Abr", "Jun", "Ago", "Out"]);
  });

  it("keeps all twelve month labels when the chart is wide enough", () => {
    const bars = buildWaterBars([], "mes", today, waterMonthTickStep(900));
    expect(bars.filter((bar) => bar.tick)).toHaveLength(12);
  });
});

describe("water chart axis", () => {
  it("usa escala padrão até 5.000 ml em passos de 1.000", () => {
    expect(waterChartYMaxMl(3200)).toBe(5000);
    expect(waterChartYTicks(3200)).toEqual([0, 1000, 2000, 3000, 4000, 5000]);
    expect(formatWaterChartYTick(0)).toBe("0\u00a0ml");
    expect(formatWaterChartYTick(1000)).toBe("1.000\u00a0ml");
  });

  it("estende o topo quando o consumo ou a meta passam de 5 L", () => {
    expect(waterChartYMaxMl(5200)).toBe(6000);
    expect(waterChartYTicks(5200)).toEqual([0, 1000, 2000, 3000, 4000, 5000, 6000]);
  });
});
