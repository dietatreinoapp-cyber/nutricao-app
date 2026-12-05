// Progressão de treinos (browser-safe): espelha a aba "Progressão" do app de treino.
import type { WorkoutDetails } from "@/lib/workout-report";
import { isCardio } from "@/lib/workout-report";

export type ProgressLog = { log_date: string; activity: string; minutes: number; details: WorkoutDetails | null };

export const MUSCLE_GROUPS = ["Peito", "Costas", "Ombros", "Bíceps", "Tríceps", "Quadríceps", "Posteriores", "Glúteos", "Panturrilha", "Abdômen"] as const;
export const OTHER_GROUP = "Outros";

const key = (v: string) => v.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
const ALIASES: Record<string, string> = { gluteo: "Glúteos", panturrilhas: "Panturrilha", abdominal: "Abdômen", abdominais: "Abdômen", "posterior de coxa": "Posteriores", "posteriores de coxa": "Posteriores" };

/** Grupamento oficial; vazio/desconhecido vira "Outros". */
export function normalizeGroup(value: string | null | undefined): string {
  if (!value?.trim()) return OTHER_GROUP;
  const k = key(value);
  return MUSCLE_GROUPS.find((g) => key(g) === k) ?? ALIASES[k] ?? OTHER_GROUP;
}

// Ordem importa: termos mais específicos primeiro.
const NAME_RULES: [RegExp, string][] = [
  [/panturrilha|gemeos|soleo|calf/, "Panturrilha"],
  [/abdom|prancha|crunch|obliq|infra|supra|plank/, "Abdômen"],
  [/triceps|frances|testa|coice|mergulho|paralela|corda.*polia|pulley.*corda/, "Tríceps"],
  [/biceps|rosca|curl/, "Bíceps"],
  [/gluteo|elevacao pelvica|hip thrust|abducao|coice.*gluteo|kickback/, "Glúteos"],
  [/flexora|stiff|terra romeno|good morning|posterior|mesa flexora|nordic/, "Posteriores"],
  [/agachamento|leg press|extensora|afundo|passada|hack|bulgaro|squat|lunge|sissy/, "Quadríceps"],
  [/desenvolvimento|elevacao lateral|elevacao frontal|crucifixo inverso|face pull|ombro|arnold|encolhimento/, "Ombros"],
  [/supino|crucifixo|peck|voador|crossover|cross over|flexao de braco|peito|chest|fly/, "Peito"],
  [/puxada|remada|pulldown|pull down|barra fixa|pull up|serrote|pullover|levantamento terra|lombar|costas|row/, "Costas"],
];

/** Infere o grupamento pelo nome do exercício quando o app de treino não enviou. */
export function inferGroupFromName(name: string): string {
  const k = key(name);
  return NAME_RULES.find(([re]) => re.test(k))?.[1] ?? OTHER_GROUP;
}

/** Grupamento enviado; se ausente ou desconhecido, inferido pelo nome. */
export function exerciseGroup(e: { name: string; group?: string | null }): string {
  const g = normalizeGroup(e.group);
  return g !== OTHER_GROUP ? g : inferGroupFromName(e.name);
}
const exKey = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();
const strength = (logs: ProgressLog[]) => logs.filter((l) => !isCardio(l.details));

/** Grupamentos com algum exercício registrado, na ordem oficial ("Outros" por último). */
export function performedGroups(logs: ProgressLog[]): string[] {
  const set = new Set<string>();
  for (const l of strength(logs)) for (const e of l.details?.exercises ?? []) if (e.sets.some((s) => Number(s.kg) > 0 || Number(s.reps) > 0)) set.add(exerciseGroup(e));
  return [...MUSCLE_GROUPS, OTHER_GROUP].filter((g) => set.has(g));
}

export function performedExercises(logs: ProgressLog[], group: string): string[] {
  const names = new Map<string, string>();
  for (const l of strength(logs)) for (const e of l.details?.exercises ?? [])
    if (exerciseGroup(e) === group && e.sets.some((s) => Number(s.kg) > 0 || Number(s.reps) > 0) && !names.has(exKey(e.name))) names.set(exKey(e.name), e.name.trim().replace(/\s+/g, " "));
  return [...names.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Um ponto por sessão: maior carga e maior nº de repetições, do mais antigo ao mais recente. */
export function exerciseProgress(logs: ProgressLog[], name: string): { date: string; kg: number; reps: number }[] {
  const k = exKey(name);
  return [...strength(logs)].sort((a, b) => a.log_date.localeCompare(b.log_date)).flatMap((l) => {
    const sets = (l.details?.exercises ?? []).filter((e) => exKey(e.name) === k).flatMap((e) => e.sets);
    const kg = Math.max(0, ...sets.map((s) => Number(s.kg) || 0));
    const reps = Math.max(0, ...sets.map((s) => Number(s.reps) || 0));
    return kg || reps ? [{ date: l.log_date, kg, reps }] : [];
  });
}

export function cardioProgress(logs: ProgressLog[], type?: string): { date: string; minutes: number; km: number; type: string }[] {
  return logs.filter((l) => isCardio(l.details) && (Number(l.minutes) > 0 || Number(l.details?.distance_km) > 0))
    .sort((a, b) => a.log_date.localeCompare(b.log_date))
    .map((l) => ({ date: l.log_date, minutes: Number(l.minutes) || 0, km: Number(l.details?.distance_km) || 0, type: l.activity.trim() || "Cardio" }))
    .filter((p) => !type || p.type === type);
}

export function performedCardioTypes(logs: ProgressLog[]): string[] {
  return [...new Set(cardioProgress(logs).map((p) => p.type))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
