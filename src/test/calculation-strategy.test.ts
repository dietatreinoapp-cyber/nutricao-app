import { describe, expect, it } from "vitest";
import { CONDUCT_RULES, conductCalorieAdjustment, cycleMacros, resizeCycleCarbs, DEFAULT_DIET_COUNT, isValidDietCount, NUTRITIONAL_STATUSES, remainingCarbs, type NutritionalStatus } from "@/lib/calculation-strategy";
import { macroKcal, proteinWeight } from "@/lib/nutrition-engine";

describe("escolhas da estratégia", () => {
  it("oferece os cinco estados nutricionais solicitados", () => {
    expect(NUTRITIONAL_STATUSES).toEqual(["Eutrófico", "Sobrepeso", "Obeso", "Falso magro", "Avançado"]);
  });
  it("começa com uma dieta", () => expect(DEFAULT_DIET_COUNT).toBe(1));
  it("aceita duas ou mais dietas sem limitar a seleção às opções rápidas", () => {
    expect(isValidDietCount(2)).toBe(true);
    expect(isValidDietCount(12)).toBe(true);
    expect(isValidDietCount(0)).toBe(false);
    expect(isValidDietCount(1.5)).toBe(false);
  });
});

describe("condutas automáticas", () => {
  it.each<[NutritionalStatus, number, number, number, number]>([
    ["Eutrófico", 2500, 2, 1, 30],
    ["Sobrepeso", 2000, 2, 0.8, 35],
    ["Obeso", 1875, 1.8, 0.7, 40],
    ["Falso magro", 2000, 2.2, 0.8, 30],
    ["Avançado", 2500, 2, 0.8, 35],
  ])("aplica os valores de %s", (status, target, protein, fat, fiber) => {
    expect(2500 + conductCalorieAdjustment(2500, status)).toBe(target);
    expect(CONDUCT_RULES[status].proteinPerKg).toBe(protein);
    expect(CONDUCT_RULES[status].fatPerKg).toBe(fat);
    expect(CONDUCT_RULES[status].fiber).toBe(fiber);
  });
  it("fecha calorias com carboidratos e recalcula quando GET muda", () => {
    const target = 2500 + conductCalorieAdjustment(2500, "Sobrepeso");
    expect(remainingCarbs(target, 160, 64)).toBe(196);
    expect(macroKcal(remainingCarbs(target, 160, 64), 160, 64)).toBe(2000);
    const newTarget = 3000 + conductCalorieAdjustment(3000, "Sobrepeso");
    expect(remainingCarbs(newTarget, 160, 64)).toBe(296);
  });
  it("preserva peso ajustado para proteína na obesidade", () => {
    const protein = proteinWeight(120, 175) * CONDUCT_RULES.Obeso.proteinPerKg;
    expect(protein).toBeCloseTo(156.94734375);
    expect(120 * CONDUCT_RULES.Obeso.fatPerKg).toBe(84);
  });
  it("não gera carboidratos negativos quando proteína e gordura excedem calorias", () => {
    expect(remainingCarbs(500, 160, 64)).toBe(0);
  });
});

describe("ciclo de carboidratos", () => {
  it("abre duas ou mais dietas preservando carboidratos já definidos", () => {
    expect(resizeCycleCarbs([], 2, 200)).toEqual(["200", "200"]);
    expect(resizeCycleCarbs(["150", "250"], 3, 200)).toEqual(["150", "250", "200"]);
  });
  it("mantém proteína e gordura iguais em todas as dietas", () => {
    const diets = cycleMacros([150, 250, 300], 160, 64);
    expect(diets.map(({ protein, fat }) => [protein, fat])).toEqual([[160, 64], [160, 64], [160, 64]]);
    expect(cycleMacros([150, 250], 180, 70).map(({ protein, fat }) => [protein, fat])).toEqual([[180, 70], [180, 70]]);
  });
  it("recalcula calorias apenas da dieta cujo carboidrato muda", () => {
    expect(cycleMacros([150, 250], 160, 64).map(d => d.kcal)).toEqual([1816, 2216]);
    expect(cycleMacros([175, 250], 160, 64).map(d => d.kcal)).toEqual([1916, 2216]);
  });
});