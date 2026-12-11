import type { Macros } from "@/lib/nutrition";

/** Browser-safe rules for the patient's daily journal ("Diário"). */

/** Calorie fields accept Brazilian thousands; weight also accepts decimal dots. */
export function parsePlanNumber(raw: string, kind: "kcal" | "weight"): number | null {
  const value = raw.trim().replace(/\s/g, "");
  if (!value) return null;
  let normalized = value;
  if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(value) && (kind === "kcal" || value.includes(","))) {
    normalized = value.replace(/\./g, "").replace(",", ".");
  } else if (/^[+-]?\d+(,\d+)?$/.test(value)) {
    normalized = value.replace(",", ".");
  } else if (!/^[+-]?\d+(\.\d+)?$/.test(value)) {
    return null;
  }
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

const WEEKDAY = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** "Hoje" jump control between diary day arrows when viewing a date 2+ days from today. */
export function showDiaryTodayJumpButton(offset: number) {
  return Math.abs(offset) >= 2;
}

/** Title shown for a date relative to today (offset in days). */
export function relativeDayLabel(offset: number, date: Date): string {
  switch (offset) {
    case 0: return "Hoje";
    case -1: return "Ontem";
    case -2: return "Anteontem";
    case 1: return "Amanhã";
    case 2: return "Depois de Amanhã";
    default: return WEEKDAY[date.getDay()] ?? "";
  }
}

/** "23 de Outubro" */
export const dayMonthLabel = (date: Date) => `${date.getDate()} de ${MONTHS[date.getMonth()]}`;

export const toISODate = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** O treino avisa quando a data principal do Diário não é o dia atual. */
export const isNonCurrentDiaryDate = (date: string, today = new Date()) => date !== toISODate(today);

export const ACTIVITIES_MET: { name: string; met: number }[] = [
  { name: "Musculação", met: 6.0 },
  { name: "Esteira (plana, ritmo moderado)", met: 3.8 },
  { name: "Corrida na esteira", met: 11.0 },
  { name: "Esteira inclinada", met: 8.0 },
  { name: "Caminhada na rua", met: 3.3 },
  { name: "Corrida na rua", met: 5.0 },
  { name: "Elíptico", met: 4.5 },
  { name: "Simulador de escada", met: 10.0 },
  { name: "Natação", met: 8.0 },
  { name: "Bicicleta ergométrica", met: 3.8 },
  { name: "HIIT em bicicleta ergométrica", met: 10.0 },
  { name: "Jump", met: 10.0 },
  { name: "Futebol", met: 7.0 },
  { name: "Vôlei", met: 3.0 },
  { name: "Aula de dança", met: 3.0 },
  { name: "Lutas", met: 5.3 },
];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
// Explicit aliases only: do not guess the MET of an ambiguous activity.
const ACTIVITY_ALIASES: Record<string, string> = {
  caminhada: "Caminhada na rua",
  "caminhada ao ar livre": "Caminhada na rua",
  "caminhada na esteira": "Esteira (plana, ritmo moderado)",
  esteira: "Esteira (plana, ritmo moderado)",
  "esteira plana": "Esteira (plana, ritmo moderado)",
  "corrida em esteira": "Corrida na esteira",
  "corrida ao ar livre": "Corrida na rua",
  escada: "Simulador de escada",
  bike: "Bicicleta ergométrica",
  bicicleta: "Bicicleta ergométrica",
  "bike ergometrica": "Bicicleta ergométrica",
  "hiit bike": "HIIT em bicicleta ergométrica",
  "hiit bicicleta": "HIIT em bicicleta ergométrica",
  danca: "Aula de dança",
  luta: "Lutas",
  lutas: "Lutas",
  boxe: "Lutas",
  "muay thai": "Lutas",
  musculacao: "Musculação",
  "treino de forca": "Musculação",
  "treino de força": "Musculação",
};
export const metFor = (activity: string) => {
  const normalized = norm(activity);
  const canonical = ACTIVITY_ALIASES[normalized] ?? activity;
  return ACTIVITIES_MET.find((a) => norm(a.name) === norm(canonical))?.met ?? null;
};

/** The official table overrides outdated METs sent by the training app. */
export const importedWorkoutMet = (activity: string, suppliedMet?: number) =>
  metFor(activity) ?? (suppliedMet != null && Number.isFinite(suppliedMet) && suppliedMet > 0 && suppliedMet <= 30 ? suppliedMet : null);

type WorkoutImportDetails = {
  kind?: "cardio" | "strength";
  exercises?: unknown[];
} | null | undefined;

/** Webhook/import from the training app: infer musculação when details carry strength data. */
export function importedWorkoutMetFromSession(activity: string, suppliedMet?: number, details?: WorkoutImportDetails) {
  const direct = importedWorkoutMet(activity, suppliedMet);
  if (direct) return direct;
  if (details?.kind === "strength" || (details?.exercises?.length ?? 0) > 0) return metFor("Musculação");
  return null;
}

/** kcal = MET × peso (kg) × minutos / 60 */
export const workoutKcal = (met: number, weightKg: number, minutes: number) => (met * weightKg * minutes) / 60;

/** Strength sessions count at most 60 minutes for calorie burn; other activities use real time. */
export const STRENGTH_MAX_MINUTES = 60;
export const billableMinutes = (activity: string, minutes: number) => {
  const canonical = ACTIVITY_ALIASES[norm(activity)] ?? activity;
  return norm(canonical) === norm("Musculação") ? Math.min(minutes, STRENGTH_MAX_MINUTES) : minutes;
};

/** Remaining kcal: (goal + burned) − consumed. */
export const remainingKcal = (goal: number, consumed: number, burned: number) => goal + burned - consumed;

export type DietGoalBasis = {
  target_kcal?: number | null;
  geb_kcal?: number | null;
  calorie_adjustment_kcal?: number | null;
};

/**
 * Initial daily goal for "kcal restantes": GEB × 1.2 + ajuste calórico
 * (the adjustment is signed: negative values subtract). Falls back to the
 * plan's fixed target_kcal for plans created before GEB was stored.
 */
export function dailyBaseGoal(diet: DietGoalBasis | null | undefined): number {
  const geb = Number(diet?.geb_kcal ?? 0);
  if (geb > 0) return geb * 1.2 + Number(diet?.calorie_adjustment_kcal ?? 0);
  return Number(diet?.target_kcal ?? 0);
}

/** Food totals supply macro targets only; the diet's VET always supplies kcal. */
export function diaryTargets(diet: DietGoalBasis | null | undefined, macros: Partial<Macros>): Partial<Macros> & { kcal: number } {
  return { ...macros, kcal: dailyBaseGoal(diet) };
}

/** Daily water goal: the professional's patient goal wins, then a per-day goal, then 3 L. */
export function waterGoalMl(patientGoal?: number | null, dayGoal?: number | null): number {
  if (patientGoal && patientGoal > 0) return patientGoal;
  if (dayGoal && dayGoal > 0) return dayGoal;
  return 3000;
}

/** VET sem atividade = GEB × 1,2 + ajuste calórico (assinado). Null when the plan has no GEB. */
export function vetWithoutActivity(geb?: number | null, adjustment?: number | null): number | null {
  const g = Number(geb ?? 0);
  return g > 0 ? g * 1.2 + Number(adjustment ?? 0) : null;
}

export type PortionFood = { id: string; name: string } & Macros;
export type PortionChoice = { food: PortionFood; plannedGrams: number; grams: number; eaten: boolean };
export type AdjustedLogItem = { food_id: string; name: string; grams: number; planned_grams: number; omitted?: boolean } & Macros;

/** Patient portion adjustments: omitted items count zero but keep the prescribed grams for audit. */
export function adjustedLogItems(choices: PortionChoice[]): AdjustedLogItem[] {
  return choices.map(({ food, plannedGrams, grams, eaten }) => {
    const g = eaten ? Math.max(0, grams) : 0;
    const f = g / 100;
    return {
      food_id: food.id, name: food.name, grams: g, planned_grams: plannedGrams,
      ...(eaten ? {} : { omitted: true }),
      kcal: food.kcal * f, carbs: food.carbs * f, protein: food.protein * f, fat: food.fat * f, fiber: food.fiber * f,
    };
  });
}

/** Rescales a logged item's macros proportionally to a new gram amount (per-item edit of custom logs). */
export function rescaleLoggedItem<T extends { grams: number } & Macros>(item: T, grams: number): T {
  const g = Math.max(0, grams);
  const f = item.grams > 0 ? g / item.grams : 0;
  return { ...item, grams: g, kcal: item.kcal * f, carbs: item.carbs * f, protein: item.protein * f, fat: item.fat * f, fiber: item.fiber * f };
}
