import { describe, expect, it } from "vitest";
import { vetWithoutActivity, dailyBaseGoal, remainingKcal, parsePlanNumber, diaryTargets } from "@/lib/diary";
import { allowsManualWorkouts } from "@/lib/patient-dashboard";

describe("VET sem atividade", () => {
  it("1900 × 1,2 + 300 = 2580", () => expect(vetWithoutActivity(1900, 300)).toBe(2580));
  it("1900 × 1,2 − 300 = 1980", () => expect(vetWithoutActivity(1900, -300)).toBe(1980));
  it("1897 is thousands of kcal, not a decimal fraction", () => {
    expect(parsePlanNumber("1.897", "kcal")).toBe(1897);
    expect(vetWithoutActivity(parsePlanNumber("1.897", "kcal"), -200)).toBeCloseTo(2076.4);
  });
  it("accepts Brazilian thousand and decimal separators", () => {
    expect(parsePlanNumber("1.900,50", "kcal")).toBe(1900.5);
    expect(parsePlanNumber("-1.000", "kcal")).toBe(-1000);
    expect(parsePlanNumber("62,5", "weight")).toBe(62.5);
    expect(parsePlanNumber("62.5", "weight")).toBe(62.5);
    expect(parsePlanNumber("inválido", "kcal")).toBeNull();
  });
  it("meal calories cannot overwrite VET and 450 burned raises 1980 to 2430", () => {
    const target = diaryTargets({ geb_kcal: 1900, calorie_adjustment_kcal: -300 }, { kcal: 2800, carbs: 300, protein: 150, fat: 80, fiber: 30 });
    expect(target.kcal).toBe(1980);
    expect(target.carbs).toBe(300);
    expect(remainingKcal(target.kcal, 0, 450)).toBe(2430);
  });
  it("restantes start at VET and grow with burned kcal", () => {
    const goal = dailyBaseGoal({ geb_kcal: 1900, calorie_adjustment_kcal: -300 });
    expect(remainingKcal(goal, 0, 400)).toBe(2380);
  });
});

describe("manual workouts by plan", () => {
  it("only diet-only plans allow manual entry", () => {
    expect(allowsManualWorkouts("dieta")).toBe(true);
    expect(allowsManualWorkouts("dieta_treino")).toBe(false);
    expect(allowsManualWorkouts("treino")).toBe(false);
  });
});

import { rescaleLoggedItem } from "@/lib/diary";
describe("rescaleLoggedItem", () => {
  it("150g -> 100g scales macros proportionally", () => {
    const r = rescaleLoggedItem({ grams: 150, kcal: 300, carbs: 0, protein: 45, fat: 15, fiber: 0 }, 100);
    expect(r.kcal).toBeCloseTo(200); expect(r.protein).toBeCloseTo(30); expect(r.grams).toBe(100);
  });
});
