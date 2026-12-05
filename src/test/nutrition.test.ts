import { describe, it, expect } from "vitest";
import { macrosFor, sumMacros } from "@/lib/nutrition";

describe("macros por 100g", () => {
  it("150g de arroz (128 kcal/100g) = 192 kcal", () => {
    const m = macrosFor({ kcal: 128, carbs: 28.1, protein: 2.5, fat: 0.2, fiber: 1.6 }, 150);
    expect(m.kcal).toBeCloseTo(192);
    expect(m.carbs).toBeCloseTo(42.15);
  });
  it("soma refeições", () => {
    const a = { kcal: 100, carbs: 10, protein: 5, fat: 2, fiber: 1 };
    expect(sumMacros([a, a]).kcal).toBe(200);
  });
});
