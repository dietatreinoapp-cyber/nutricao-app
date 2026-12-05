import { describe, expect, it } from "vitest";
import { cardioProgress, exerciseProgress, performedCardioTypes, performedExercises, performedGroups, type ProgressLog } from "./workout-progress";

const logs: ProgressLog[] = [
  { log_date: "2026-11-02", activity: "Musculação", minutes: 60, details: { kind: "strength", exercises: [{ name: "Supino reto", group: "Peito", sets: [{ kg: 30, reps: 10 }, { kg: 32, reps: 8 }] }, { name: "Rosca", sets: [{ kg: 10, reps: 12 }] }] } },
  { log_date: "2026-11-01", activity: "Musculação", minutes: 55, details: { kind: "strength", exercises: [{ name: "Supino  reto", group: "peito", sets: [{ kg: 28, reps: 12 }] }] } },
  { log_date: "2026-11-03", activity: "Esteira", minutes: 30, details: { kind: "cardio", distance_km: 3 } },
  { log_date: "2026-11-04", activity: "Natação", minutes: 40, details: { kind: "cardio", distance_km: null } },
];

describe("progressão de treinos", () => {
  it("lista grupamentos realizados, inferindo pelo nome quando falta grupo", () => expect(performedGroups(logs)).toEqual(["Peito", "Bíceps"]));
  it("agrupa o mesmo exercício ignorando espaços/maiúsculas", () => expect(performedExercises(logs, "Peito")).toEqual(["Supino reto"]));
  it("um ponto por sessão com maior carga e maior reps, em ordem de data", () =>
    expect(exerciseProgress(logs, "Supino reto")).toEqual([{ date: "2026-11-01", kg: 28, reps: 12 }, { date: "2026-11-02", kg: 32, reps: 10 }]));
  it("cardio por modalidade com minutos e km", () => {
    expect(performedCardioTypes(logs)).toEqual(["Esteira", "Natação"]);
    expect(cardioProgress(logs, "Esteira")).toEqual([{ date: "2026-11-03", minutes: 30, km: 3, type: "Esteira" }]);
  });
});

import { inferGroupFromName, exerciseGroup } from "./workout-progress";
describe("inferência de grupamento", () => {
  it("classifica pelo nome", () => {
    expect(inferGroupFromName("Supino reto")).toBe("Peito");
    expect(inferGroupFromName("Puxada frontal")).toBe("Costas");
    expect(inferGroupFromName("Rosca direta")).toBe("Bíceps");
    expect(inferGroupFromName("Tríceps corda")).toBe("Tríceps");
    expect(inferGroupFromName("Cadeira extensora")).toBe("Quadríceps");
    expect(inferGroupFromName("Mesa flexora")).toBe("Posteriores");
    expect(inferGroupFromName("Elevação lateral")).toBe("Ombros");
    expect(inferGroupFromName("Crucifixo inverso")).toBe("Ombros");
    expect(inferGroupFromName("Xyz")).toBe("Outros");
  });
  it("grupo enviado prevalece", () => {
    expect(exerciseGroup({ name: "Supino", group: "Ombros" })).toBe("Ombros");
  });
});
