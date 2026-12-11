import { describe, expect, it } from "vitest";
import { dailyBaseGoal, dayMonthLabel, importedWorkoutMet, importedWorkoutMetFromSession, isNonCurrentDiaryDate, metFor, relativeDayLabel, remainingKcal, showDiaryTodayJumpButton, workoutKcal } from "./diary";

describe("diário", () => {
  const thu = new Date(2026, 9, 22);
  it("rótulos relativos", () => {
    expect(relativeDayLabel(0, thu)).toBe("Hoje");
    expect(relativeDayLabel(-1, thu)).toBe("Ontem");
    expect(relativeDayLabel(-2, thu)).toBe("Anteontem");
    expect(relativeDayLabel(1, thu)).toBe("Amanhã");
    expect(relativeDayLabel(2, thu)).toBe("Depois de Amanhã");
    expect(relativeDayLabel(-3, new Date(2026, 9, 19))).toBe("Segunda-feira");
  });
  it("botão Hoje entre as setas a partir de 2 dias", () => {
    expect(showDiaryTodayJumpButton(0)).toBe(false);
    expect(showDiaryTodayJumpButton(1)).toBe(false);
    expect(showDiaryTodayJumpButton(-1)).toBe(false);
    expect(showDiaryTodayJumpButton(2)).toBe(true);
    expect(showDiaryTodayJumpButton(-2)).toBe(true);
    expect(showDiaryTodayJumpButton(5)).toBe(true);
  });
  it("formato da data", () => expect(dayMonthLabel(new Date(2026, 9, 21))).toBe("21 de Outubro"));
  it("avisa somente quando a data de registro do treino não é hoje", () => {
    const today = new Date(2026, 10, 27, 12);
    expect(isNonCurrentDiaryDate("2026-11-26", today)).toBe(true);
    expect(isNonCurrentDiaryDate("2026-11-28", today)).toBe(true);
    expect(isNonCurrentDiaryDate("2026-11-27", today)).toBe(false);
  });
  it("kcal do treino por MET", () => {
    expect(metFor("Musculação")).toBe(6.0);
    expect(metFor("corrida na rua")).toBe(5.0);
    expect(workoutKcal(6.0, 80, 60)).toBeCloseTo(480);
  });
  it("kcal restantes somam o treino", () => expect(remainingKcal(2000, 500, 300)).toBe(1800));
  it.each([
    ["Musculação", 6], ["Esteira (plana, ritmo moderado)", 3.8],
    ["Corrida na esteira", 11], ["Esteira inclinada", 8],
    ["Caminhada na rua", 3.3], ["Corrida na rua", 5], ["Elíptico", 4.5],
    ["Simulador de escada", 10], ["Natação", 8], ["Bicicleta ergométrica", 3.8],
    ["HIIT em bicicleta ergométrica", 10], ["Jump", 10], ["Futebol", 7],
    ["Vôlei", 3], ["Aula de dança", 3], ["Lutas", 5.3],
  ])("MET oficial de %s = %s", (activity, met) => expect(metFor(String(activity))).toBe(met));
  it("caminhada não aceita o MET de musculação enviado pelo parceiro", () => {
    const met = importedWorkoutMet("  CAMINHADA  ", 6);
    expect(met).toBe(3.3);
    expect(workoutKcal(met ?? 0, 80, 60)).toBe(264);
  });
  it("MET oficial prevalece sobre valor antigo do parceiro", () => {
    expect(importedWorkoutMet("Musculação", 4.8)).toBe(6);
    expect(importedWorkoutMet("Corrida na esteira", 9.8)).toBe(11);
  });
  it.each([
    ["Caminhada na esteira", 3.8], ["Esteira", 3.8], ["Bike", 3.8],
    ["HIIT Bike", 10], ["Escada", 10], ["Dança", 3], ["Luta", 5.3], ["Boxe", 5.3], ["Muay Thai", 5.3],
  ])("reconhece nome alternativo %s", (activity, met) => expect(metFor(String(activity))).toBe(met));
  it("atividade desconhecida não vira musculação", () => {
    expect(importedWorkoutMet("Cardio")).toBeNull();
    expect(importedWorkoutMet("Outra atividade", 7.5)).toBe(7.5);
    expect(importedWorkoutMet("Outra atividade", 0)).toBeNull();
  });
  it("sessão de força do app de treino usa MET de musculação", () => {
    expect(importedWorkoutMetFromSession("Treino A", undefined, { kind: "strength", exercises: [] })).toBe(6);
    expect(importedWorkoutMetFromSession("Peito", undefined, { exercises: [{ name: "Supino", sets: [] }] })).toBe(6);
  });
});

import { waterGoalMl as _wg } from "./diary";
describe("waterGoalMl", () => {
  it("uses the professional's patient goal first", () => expect(_wg(3500, 3000)).toBe(3500));
  it("falls back to the day goal", () => expect(_wg(null, 2500)).toBe(2500));
  it("defaults to 3000 ml", () => expect(_wg(null, null)).toBe(3000));
});

describe("dailyBaseGoal", () => {
  it("meta inicial = GEB × 1,2 + ajuste negativo", () => {
    expect(dailyBaseGoal({ geb_kcal: 1700, calorie_adjustment_kcal: -300, target_kcal: 9999 })).toBeCloseTo(1740);
  });
  it("ajuste positivo soma", () => {
    expect(dailyBaseGoal({ geb_kcal: 1700, calorie_adjustment_kcal: 300 })).toBeCloseTo(2340);
  });
  it("ajuste ausente conta como zero", () => {
    expect(dailyBaseGoal({ geb_kcal: 2000 })).toBeCloseTo(2400);
  });
  it("planos antigos sem GEB usam a meta fixa do plano", () => {
    expect(dailyBaseGoal({ target_kcal: 2156 })).toBe(2156);
    expect(dailyBaseGoal(null)).toBe(0);
  });
});

import { adjustedLogItems } from "./diary";
describe("ajuste de porções", () => {
  const food = { id: "a", name: "Arroz", kcal: 128, carbs: 28, protein: 2.5, fat: 0.2, fiber: 1.6 };
  it("150 g em vez de 100 g recalcula e guarda o planejado", () => {
    const [i] = adjustedLogItems([{ food, plannedGrams: 100, grams: 150, eaten: true }]);
    expect(i!.kcal).toBeCloseTo(192);
    expect(i!.planned_grams).toBe(100);
  });
  it("item omitido conta zero", () => {
    const [i] = adjustedLogItems([{ food, plannedGrams: 100, grams: 100, eaten: false }]);
    expect(i!.kcal).toBe(0);
    expect(i!.omitted).toBe(true);
  });
});
