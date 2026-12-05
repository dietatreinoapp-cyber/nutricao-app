// Relatório de treino vindo do app de treino (browser-safe; usado no Histórico e no webhook).
import { billableMinutes, importedWorkoutMet, workoutKcal } from "@/lib/diary";

export type WorkoutSet = { kg?: number | null; reps?: number | null };
export type WorkoutExercise = { name: string; group?: string | null; sets: WorkoutSet[] };
export type WorkoutDetails = {
  kind?: "cardio" | "strength";
  title?: string;
  distance_km?: number | null;
  pace?: string | null;
  note?: string | null;
  exercises?: WorkoutExercise[];
};

const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** "1ª 30kg x 12 · 2ª 30kg x 12" */
export function formatSets(sets: WorkoutSet[]): string {
  return sets
    .map((s, i) => {
      const kg = s.kg != null ? `${num(Number(s.kg))}kg` : "";
      const reps = s.reps != null ? `${s.reps}` : "";
      return `${i + 1}ª ${[kg, reps].filter(Boolean).join(" x ")}`.trim();
    })
    .join(" · ");
}

/** "19 min · 1 km · 1:54/100m" */
export function formatCardioLine(minutes: number, d?: WorkoutDetails | null): string {
  const parts = [`${num(Number(minutes))} min`];
  if (d?.distance_km) parts.push(`${num(Number(d.distance_km))} km`);
  if (d?.pace) parts.push(d.pace);
  return parts.join(" · ");
}

/** Cardio quando o app informa, ou quando não há exercícios de força listados. */
export function isCardio(d?: WorkoutDetails | null): boolean {
  if (d?.kind) return d.kind === "cardio";
  return !(d?.exercises && d.exercises.length > 0);
}

/** Título: apenas o nome da modalidade ("Musculação", "Natação"). */
export function workoutTitle(
  activity: string,
  d?: WorkoutDetails | null,
): { main: string; sub: string | null } {
  return { main: activity?.trim() || d?.title?.trim() || "Treino", sub: null };
}

/** Agrupa a musculação e os cardios enviados pelo Nimble com o mesmo identificador-base. */
export function workoutGroupKey(workout: { id: string; external_id?: string | null }): string {
  return workout.external_id?.replace(/-cardio(?:-\d+)?$/, "") || workout.id;
}

/** Recalcula com a tabela oficial e preserva o limite de 60 minutos da musculação. */
export function editedWorkoutKcal(
  activity: string,
  minutes: number,
  weightKg: number,
  suppliedMet?: number,
): number | null {
  const met = importedWorkoutMet(activity, suppliedMet);
  if (!met || !(minutes > 0) || minutes > 1440 || !(weightKg > 0)) return null;
  return Math.round(workoutKcal(met, weightKg, billableMinutes(activity, minutes)));
}

/** Ritmo atualizado após editar minutos ou distância do cardio. */
export function cardioPace(
  minutes: number,
  distanceKm: number | null,
  activity: string,
): string | null {
  if (!distanceKm || !(minutes > 0) || !(distanceKm > 0)) return null;
  const swimming = /nata[cç][aã]o|swim/i.test(activity);
  const units = swimming ? distanceKm * 10 : distanceKm;
  const totalSeconds = (minutes * 60) / units;
  const wholeMinutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  return `${wholeMinutes}:${String(seconds).padStart(2, "0")}/${swimming ? "100m" : "km"}`;
}

/** Edição imutável de uma única série; entradas inválidas não alteram o exercício. */
export function updateWorkoutSet(
  exercises: WorkoutExercise[],
  exerciseIndex: number,
  setIndex: number,
  field: "kg" | "reps",
  raw: string,
): WorkoutExercise[] {
  const value = raw.trim() ? Number(raw.replace(",", ".")) : null;
  if (
    value != null &&
    (!Number.isFinite(value) || value < 0 || (field === "reps" && !Number.isInteger(value)))
  )
    return exercises;
  return exercises.map((exercise, i) =>
    i !== exerciseIndex
      ? exercise
      : {
          ...exercise,
          sets: exercise.sets.map((set, j) => (j !== setIndex ? set : { ...set, [field]: value })),
        },
  );
}
