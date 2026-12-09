import { describe, expect, it } from "vitest";
import { duplicateTrainingDay, emptyTrainingDraft, emptyTrainingExercise, isProfessionalTrainingRole, mergeGeneratedTraining, parseGeneratedTraining } from "@/lib/training-builder";

describe("Professional training prescriptions", () => {
  it("starts with a blank sheet without copying a previous prescription", () => {
    const first = emptyTrainingDraft();
    const day = first.days[0];
    if (!day) throw new Error("Missing day");
    day.exercises.push({ ...emptyTrainingExercise(), name: "Supino reto" });
    const next = emptyTrainingDraft();
    expect(next.name).toBe("");
    expect(next.patientId).toBe("");
    expect(next.days[0]?.exercises).toEqual([]);
  });
  it("duplicates prescriptions with independent exercise identifiers", () => {
    const day = emptyTrainingDraft().days[0];
    if (!day) throw new Error("Missing day");
    day.exercises = [{ ...emptyTrainingExercise(), name: "Supino", sets: "3", reps: "8-10", rir: "1-2", note: "Descanso de 2 minutos" }];
    const copy = duplicateTrainingDay(day, 1);
    expect(copy.label).toBe("B");
    expect(copy.exercises[0]?.id).not.toBe(day.exercises[0]?.id);
    expect(copy.exercises[0]?.reps).toBe("8-10");
    expect(copy.exercises[0]?.note).toBe("Descanso de 2 minutos");
  });
  it("applies AI prescriptions without changing the chosen patient or dates", () => {
    const current = { ...emptyTrainingDraft(), patientId: "patient-1", startsOn: "2026-11-27", endsOn: "2026-12-27" };
    const generated = { ...emptyTrainingDraft(), name: "Treino A/B" };
    const merged = mergeGeneratedTraining(current, generated);
    expect(merged.patientId).toBe("patient-1");
    expect(merged.startsOn).toBe("2026-11-27");
    expect(merged.endsOn).toBe("2026-12-27");
    expect(merged.name).toBe("Treino A/B");
  });
  it("preserves AI cardio and range prescriptions but rejects empty strength days", () => {
    const draft = emptyTrainingDraft();
    expect(() => parseGeneratedTraining(draft)).toThrow();
    const day = draft.days[0];
    if (!day) throw new Error("Missing day");
    day.exercises = [{ ...emptyTrainingExercise(), name: "Supino", sets: "3", reps: "8-10", alternativeName: "Supino com halteres", biset: "par-1" }];
    day.cardioGuidance = "20 minutos de esteira";
    const result = parseGeneratedTraining(draft);
    expect(result.days[0]?.exercises[0]?.reps).toBe("8-10");
    expect(result.days[0]?.cardioGuidance).toBe("20 minutos de esteira");
    expect(result.days[0]?.exercises[0]?.alternativeName).toBe("Supino com halteres");
  });
  it("only allows professional roles to generate a training sheet", () => {
    expect(isProfessionalTrainingRole([{ role: "professional" }])).toBe(true);
    expect(isProfessionalTrainingRole([{ role: "student" }])).toBe(false);
    expect(isProfessionalTrainingRole([])).toBe(false);
  });
});
import { toTrainingAppSheet, trainingDraftProblems, trainingGuidelineBulletItems } from "@/lib/training-builder";
describe("Publishing to the training app", () => {
  const draft = () => {
    const d = emptyTrainingDraft();
    d.name = "Ficha 1"; d.patientId = "p1";
    d.days[0]!.exercises = [{ ...emptyTrainingExercise(), name: "Supino", group: "Peito", sets: "3", reps: "8-12" }, { ...emptyTrainingExercise(), name: "Remada", group: "Costas", sets: "4", reps: "12; 10; 8; 8" }];
    return d;
  };
  it("blocks publishing without patient e-mail or exercises", () => {
    expect(trainingDraftProblems(draft(), null)).toContain("O paciente selecionado não tem e-mail cadastrado.");
    const empty = draft(); empty.days[0]!.exercises = [];
    expect(trainingDraftProblems(empty, "a@b.com")).toContain("Treino A não tem exercícios.");
    expect(trainingDraftProblems(draft(), "a@b.com")).toEqual([]);
  });
  it("flattens training guidelines into bullet lines", () => {
    const items = trainingGuidelineBulletItems([
      ["Aquecimento", "- 5 min esteira\n- Mobilidade"],
      ["Cardio", "Finalizar com 10 min."],
    ]);
    expect(items).toEqual(["5 min esteira", "Mobilidade", "Finalizar com 10 min."]);
  });

  it("keeps rep ranges and per-set targets in the native format", () => {
    const sheet = toTrainingAppSheet(draft(), " A@B.com ", true);
    const [supino, remada] = sheet.plan[0]!.exercises;
    expect(sheet.student_email).toBe("a@b.com");
    expect(supino).toMatchObject({ sets: 3, reps: 12, note: "8-12 reps" });
    expect(remada).toMatchObject({ sets: 4, reps: 12, targets: ["12", "10", "8", "8"] });
  });
});
