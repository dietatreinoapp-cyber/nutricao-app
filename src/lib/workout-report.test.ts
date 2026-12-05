import { describe, expect, it } from "vitest";
import {
  cardioPace,
  editedWorkoutKcal,
  formatCardioLine,
  formatSets,
  isCardio,
  updateWorkoutSet,
  workoutGroupKey,
  workoutTitle,
} from "./workout-report";

describe("workout report", () => {
  it("formata séries", () =>
    expect(
      formatSets([
        { kg: 30, reps: 12 },
        { kg: 30, reps: 12 },
      ]),
    ).toBe("1ª 30kg x 12 · 2ª 30kg x 12"));
  it("linha de cardio", () =>
    expect(formatCardioLine(19, { distance_km: 1, pace: "1:54/100m" })).toBe(
      "19 min · 1 km · 1:54/100m",
    ));
  it("força com divisão", () => {
    const d = {
      title: "Treino B",
      exercises: [{ name: "Leg press", sets: [{ kg: 150, reps: 9 }] }],
    };
    expect(isCardio(d)).toBe(false);
    expect(workoutTitle("Musculação", d)).toEqual({ main: "Musculação", sub: null });
  });
  it("cardio", () => expect(workoutTitle("Natação", null)).toEqual({ main: "Natação", sub: null }));
  it("agrupa musculação e cardio pós-treino pelo mesmo identificador", () => {
    expect(workoutGroupKey({ id: "1", external_id: "sessao-1" })).toBe(
      workoutGroupKey({ id: "2", external_id: "sessao-1-cardio" }),
    );
    expect(workoutGroupKey({ id: "3", external_id: "sessao-1-cardio-2" })).toBe("sessao-1");
  });
  it("recalcula 90 minutos de musculação com o teto oficial de 60 minutos", () => {
    expect(editedWorkoutKcal("Musculação", 90, 80, 6)).toBe(480);
  });
  it("calcula 30 minutos de esteira e permite somar ao gasto principal", () => {
    const strength = editedWorkoutKcal("Musculação", 60, 80, 6)!;
    const cardio = editedWorkoutKcal("Esteira (plana, ritmo moderado)", 30, 80, 3.8)!;
    expect(cardio).toBe(152);
    expect(strength + cardio).toBe(632);
  });
  it("atualiza somente carga e repetição da série escolhida", () => {
    const exercises = [
      {
        name: "Supino",
        sets: [
          { kg: 30, reps: 12 },
          { kg: 35, reps: 10 },
        ],
      },
    ];
    expect(updateWorkoutSet(exercises, 0, 1, "kg", "37,5")[0]?.sets).toEqual([
      { kg: 30, reps: 12 },
      { kg: 37.5, reps: 10 },
    ]);
    expect(updateWorkoutSet(exercises, 0, 0, "reps", "8")[0]?.sets).toEqual([
      { kg: 30, reps: 8 },
      { kg: 35, reps: 10 },
    ]);
  });
  it("atualiza o ritmo ao editar o cardio", () => {
    expect(cardioPace(30, 5, "Corrida na rua")).toBe("6:00/km");
    expect(cardioPace(20, null, "Esteira")).toBeNull();
  });
});
