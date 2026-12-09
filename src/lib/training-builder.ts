import { z } from "zod";
import { plainRichText, richTextGuidelineItems } from "./rich-text";

export const TRAINING_GROUPS = ["Peito", "Costas", "Ombros", "Bíceps", "Tríceps", "Quadríceps", "Posteriores", "Glúteos", "Panturrilha", "Abdômen", "Outros"];
const text = z.string().max(2000);
export const trainingExerciseSchema = z.object({
  id: z.string(), name: text, group: text, sets: z.string(), reps: text,
  rir: text, note: text, guidance: text, alternativeName: text, alternativeGroup: text, biset: text,
});
export const trainingDaySchema = z.object({
  id: z.string(), label: text, weekday: text, title: text, subtitle: text, focus: text,
  cardioOnly: z.boolean(), cardioGuidance: text, exercises: z.array(trainingExerciseSchema).max(60),
});
export const trainingDraftSchema = z.object({
  name: text, patientId: z.string(), startsOn: z.string(), endsOn: z.string(),
  cardioGoalMinutes: z.string(), guidelines: text, days: z.array(trainingDaySchema).min(1).max(26),
});
export type TrainingExercise = z.infer<typeof trainingExerciseSchema>;
export type TrainingDay = z.infer<typeof trainingDaySchema>;
export type TrainingDraft = z.infer<typeof trainingDraftSchema>;
export const trainingTextSchema = z.object({ text: z.string().trim().min(15).max(15000) });

export function emptyTrainingDay(index = 0): TrainingDay {
  const label = String.fromCharCode(65 + index);
  return { id: crypto.randomUUID(), label, weekday: "", title: "", subtitle: "", focus: "", cardioOnly: false, cardioGuidance: "", exercises: [] };
}
export function emptyTrainingDraft(): TrainingDraft {
  return { name: "", patientId: "", startsOn: "", endsOn: "", cardioGoalMinutes: "", guidelines: "", days: [emptyTrainingDay()] };
}
export function emptyTrainingExercise(): TrainingExercise {
  return { id: crypto.randomUUID(), name: "", group: "", sets: "", reps: "", rir: "", note: "", guidance: "", alternativeName: "", alternativeGroup: "", biset: "" };
}
export function duplicateTrainingDay(source: TrainingDay, index: number): TrainingDay {
  return { ...source, id: crypto.randomUUID(), label: String.fromCharCode(65 + index), exercises: source.exercises.map(ex => ({ ...ex, id: crypto.randomUUID() })) };
}
export function mergeGeneratedTraining(current: TrainingDraft, generated: TrainingDraft): TrainingDraft {
  return { ...generated, patientId: current.patientId, startsOn: current.startsOn, endsOn: current.endsOn };
}
export function isProfessionalTrainingRole(roles: { role: string }[]): boolean {
  return roles.some(row => row.role === "professional");
}

// Strict structured output: missing prescription details remain empty for professional review.
const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const string = { type: "string" };
export const generatedTrainingJsonSchema = object({
  name: string, patientId: string, startsOn: string, endsOn: string, cardioGoalMinutes: string, guidelines: string,
  days: { type: "array", items: object({
    id: string, label: string, weekday: string, title: string, subtitle: string, focus: string,
    cardioOnly: { type: "boolean" }, cardioGuidance: string,
    exercises: { type: "array", items: object(Object.fromEntries(Object.keys(trainingExerciseSchema.shape).map(key => [key, string]))) },
  }) },
});

export function parseGeneratedTraining(raw: unknown): TrainingDraft {
  const draft = trainingDraftSchema.parse(raw);
  if (draft.days.some(day => !day.cardioOnly && day.exercises.length === 0)) throw new Error("Ficha sem exercícios em um dos dias de musculação.");
  return { ...draft, patientId: "", startsOn: "", endsOn: "", days: draft.days.map(day => ({
    ...day, id: crypto.randomUUID(), exercises: day.exercises.map(ex => ({ ...ex, id: crypto.randomUUID() })),
  })) };
}
// Converts the editor draft into the training app's native sheet contract.
export type TrainingAppSheet = {
  name: string; student_email: string; starts_on: string | null; ends_on: string | null;
  cardio_goal_minutes: number | null; guidelines: [string, string][] | null; active: boolean;
  plan: { id: string; label: string; weekday: string; title: string; subtitle?: string; focus: string; cardioOnly?: boolean; cardioGuidance?: string;
    exercises: { name: string; group: string; sets: number; reps: number; rir: string; note: string; guidance?: string; targets?: string[]; biset?: string; alternative?: { name: string; group: string } }[] }[];
};
export function trainingDraftProblems(draft: TrainingDraft, email: string | null | undefined): string[] {
  const problems: string[] = [];
  if (!draft.name.trim()) problems.push("Informe o nome da ficha.");
  if (!draft.patientId) problems.push("Selecione o paciente.");
  else if (!email?.trim()) problems.push("O paciente selecionado não tem e-mail cadastrado.");
  if (draft.startsOn && draft.endsOn && draft.endsOn < draft.startsOn) problems.push("O fim da validade deve ser depois do início.");
  if (draft.days.length > 14) problems.push("O app de treino aceita até 14 treinos por ficha.");
  draft.days.forEach(day => {
    if (!day.cardioOnly && !day.exercises.some(ex => ex.name.trim())) problems.push(`Treino ${day.label || "sem letra"} não tem exercícios.`);
  });
  return problems;
}
export function trainingGuidelineBulletItems(guidelines: [string, string][] | null | undefined): string[] {
  if (!guidelines?.length) return [];
  const out: string[] = [];
  for (const [title, body] of guidelines) {
    if (body.trim()) out.push(...richTextGuidelineItems(body));
    else {
      const plain = plainRichText(title).trim();
      if (plain && plain !== "Diretriz") out.push(plain);
    }
  }
  return out;
}

export function toTrainingAppSheet(draft: TrainingDraft, email: string, active: boolean): TrainingAppSheet {
  const guidelines = draft.guidelines.split(/\n\s*\n/).map(block => block.trim()).filter(Boolean).map(block => {
    const [first = "", ...rest] = block.split("\n");
    return rest.length ? [first.trim(), rest.join("\n").trim()] as [string, string] : ["Diretriz", first.trim()] as [string, string];
  });
  const cardio = Number(draft.cardioGoalMinutes);
  return {
    name: draft.name.trim(), student_email: email.trim().toLowerCase(), active,
    starts_on: draft.startsOn || null, ends_on: draft.endsOn || null,
    cardio_goal_minutes: draft.cardioGoalMinutes.trim() && Number.isFinite(cardio) ? Math.max(0, Math.round(cardio)) : null,
    guidelines: guidelines.length ? guidelines : null,
    plan: draft.days.map((day, index) => {
      const label = day.label.trim() || String.fromCharCode(65 + index);
      return {
        id: label, label, weekday: day.weekday || "Livre", title: day.title.trim() || `Treino ${label}`, focus: day.focus.trim(),
        ...(day.subtitle.trim() ? { subtitle: day.subtitle.trim() } : {}),
        ...(day.cardioOnly ? { cardioOnly: true } : {}),
        ...(day.cardioGuidance.trim() ? { cardioGuidance: day.cardioGuidance.trim() } : {}),
        exercises: day.cardioOnly ? [] : day.exercises.filter(ex => ex.name.trim()).map(ex => {
          const targets = ex.reps.split(";").map(item => item.trim()).filter(Boolean);
          const numbers = (ex.reps.match(/\d+/g) ?? []).map(Number).filter(n => n > 0);
          const reps = Math.min(200, numbers.length ? Math.max(...numbers) : 10);
          const range = targets.length === 1 && /\d\s*[-–]\s*\d/.test(ex.reps) ? `${ex.reps.trim()} reps` : "";
          const group = ex.group || "Outros";
          return {
            name: ex.name.trim(), group, sets: Math.min(20, Math.max(1, Math.round(Number(ex.sets)) || 3)), reps, rir: ex.rir.trim(),
            note: [range, ex.note.trim()].filter(Boolean).join(" · "),
            ...(ex.guidance.trim() ? { guidance: ex.guidance.trim() } : {}),
            ...(targets.length > 1 ? { targets } : {}),
            ...(ex.biset.trim() ? { biset: ex.biset.trim() } : {}),
            ...(ex.alternativeName.trim() ? { alternative: { name: ex.alternativeName.trim(), group: ex.alternativeGroup || group } } : {}),
          };
        }),
      };
    }),
  };
}
