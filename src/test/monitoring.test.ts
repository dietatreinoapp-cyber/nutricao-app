import { describe, expect, it } from "vitest";
import {
  buildDiaryPatientMetas,
  coachMetasToDiaryItems,
  diaryMetasCarouselStats,
  estimatedDailyKcal,
  healthStatus,
  calendarDateInSaoPaulo,
  isMonday,
  mergeDiaryPatientMetas,
  isMissingCoachGoalsTableError,
  trainingWeek,
  weekStart,
  weeklyMetasGoals,
  weeklyMetasProgress,
} from "@/lib/monitoring";
import { billableMinutes } from "@/lib/diary";

describe("monitoring rules", () => {
  it("calendarDateInSaoPaulo follows America/Sao_Paulo", () => {
    const utc = new Date("2026-12-09T02:30:00.000Z"); // 08/12/2026 23:30 em SP
    expect(calendarDateInSaoPaulo(utc)).toBe("2026-12-08");
  });
  it("weekStart returns Monday", () => {
    expect(weekStart("2026-11-04")).toBe("2026-11-02");
    expect(weekStart("2026-11-08")).toBe("2026-11-02");
    expect(isMonday("2026-11-02")).toBe(true);
    expect(isMonday("2026-11-03")).toBe(false);
  });
  it("adherence adjusts -10%, +5%, +10%", () => {
    expect(estimatedDailyKcal(2000, "menos")).toBe(1800);
    expect(estimatedDailyKcal(2000, "total")).toBe(2000);
    expect(estimatedDailyKcal(2000, "mais_1_2")).toBe(2100);
    expect(estimatedDailyKcal(2000, "mais_3")).toBe(2200);
  });
  it("training week 4/8", () => {
    expect(trainingWeek("2026-10-12", 8, "2026-11-03")).toMatchObject({ current: 4, remaining: 4 });
  });
  it("weekly metas counts days in calendar week", () => {
    expect(weeklyMetasGoals("dieta_treino")).toEqual({ dietGoal: 5, workoutGoal: 5 });
    expect(weeklyMetasGoals("treino")).toEqual({ dietGoal: 0, workoutGoal: 5 });
    const p = weeklyMetasProgress(
      "2026-11-05",
      ["2026-11-03", "2026-11-04", "2026-11-04", "2026-10-30"],
      ["2026-11-03", "2026-11-05"],
      weeklyMetasGoals("dieta_treino"),
    );
    expect(p).toMatchObject({ dietDone: 2, workoutDone: 2, achieved: 4, total: 10, monday: "2026-11-02" });
  });
  it("health colors", () => {
    expect(healthStatus({ dietDays7: 0, workouts7: 0, workoutTarget: 5, daysSinceWeight: 1 })).toBe("vermelho");
    expect(healthStatus({ dietDays7: 5, workouts7: 4, workoutTarget: 5, daysSinceWeight: 2 })).toBe("verde");
    expect(healthStatus({ dietDays7: 2, workouts7: 1, workoutTarget: 5, daysSinceWeight: 20 })).toBe("amarelo");
  });
  it("builds diary metas from trainer goals and diary logs", () => {
    const m = buildDiaryPatientMetas({
      today: "2026-11-05",
      serviceType: "dieta_treino",
      weightKg: 75,
      weightGoalTargetKg: null,
      weightGoalWeeklyKg: 0,
      monthWeightDeltaKg: 0.2,
      waterGoalMl: 3000,
      todayWaterMl: 3200,
      todayFatG: 55,
      fatTargetG: 60,
      plannedMealsPerDay: 5,
      mealLogCountByDate: { "2026-11-03": 5, "2026-11-04": 4, "2026-11-05": 5 },
      workoutDates: ["2026-11-03"],
    });
    expect(m.dieta.find((x) => x.id === "water-day")?.status).toBe("done");
    expect(m.dieta.find((x) => x.id === "no-skip-week")?.status).toBe("failed");
    expect(m.treino.find((x) => x.id === "workout-week")?.status).toBe("pending");
    expect(diaryMetasCarouselStats(m)).toMatchObject({ dietDone: 3, dietGoal: 5, workoutDone: 0, workoutGoal: 1, achieved: 3, total: 6 });
  });
  it("merges coach metas and excludes them from carousel totals", () => {
    const auto = buildDiaryPatientMetas({
      today: "2026-11-05",
      serviceType: "treino",
      weightKg: null,
      weightGoalTargetKg: null,
      weightGoalWeeklyKg: null,
      monthWeightDeltaKg: null,
      waterGoalMl: 0,
      todayWaterMl: 0,
      todayFatG: 0,
      fatTargetG: 0,
      plannedMealsPerDay: 0,
      mealLogCountByDate: {},
      workoutDates: ["2026-11-03"],
    });
    const coach = coachMetasToDiaryItems([
      { id: "a", category: "treino", period: "dia", body: "Alongar 10min", sort_order: 0 },
    ]);
    const merged = mergeDiaryPatientMetas(auto, { dieta: [], treino: coach });
    expect(merged.treino).toHaveLength(2);
    expect(diaryMetasCarouselStats(merged)).toMatchObject({ workoutGoal: 1, total: 1 });
  });
  it("detects missing coach goals tables in Supabase errors", () => {
    expect(isMissingCoachGoalsTableError({ code: "PGRST205", message: "table patient_diary_metas" })).toBe(true);
    expect(isMissingCoachGoalsTableError({ message: "permission denied" })).toBe(false);
  });
  it("strength capped at 60 minutes, cardio not", () => {
    expect(billableMinutes("Musculação", 90)).toBe(60);
    expect(billableMinutes("Musculação", 45)).toBe(45);
    expect(billableMinutes("Corrida na rua", 90)).toBe(90);
  });
});
