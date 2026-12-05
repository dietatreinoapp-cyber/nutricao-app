import { describe, expect, it } from "vitest";
import { checkinEstimates } from "@/lib/monitoring";

describe("registro simplificado no gráfico de kcal", () => {
  it("cobre os 7 dias anteriores à segunda do check-in", () => {
    const r = checkinEstimates([{ week_date: "2026-11-23", diet_mode: "estimativa", estimated_daily_kcal: 2100 }]);
    expect(r.ranges).toEqual([{ from: "2026-11-16", to: "2026-11-22", kcal: 2100 }]);
    expect(r.days.get("2026-11-16")).toBe(2100);
    expect(r.days.has("2026-11-23")).toBe(false);
  });
  it("check-in dia a dia não substitui nada", () => {
    expect(checkinEstimates([{ week_date: "2026-11-23", diet_mode: "manual", estimated_daily_kcal: null }]).days.size).toBe(0);
  });
});
