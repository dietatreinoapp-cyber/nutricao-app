// Browser-safe rules for "Monitoramento de Progresso" and the Monday weekly check-in.
import { addDays, daysBetween } from "@/lib/patient-dashboard";

export type Health = "verde" | "amarelo" | "vermelho";
export const HEALTH_LABELS: Record<Health, string> = { verde: "Ativo", amarelo: "Atenção", vermelho: "Risco" };

const SAO_PAULO = "America/Sao_Paulo";

/** Calendar date (YYYY-MM-DD) in America/Sao_Paulo — same rule as defer_weekly_checkin in the DB. */
export function calendarDateInSaoPaulo(at = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: SAO_PAULO }).format(at);
}

/** Monday (ISO date) of the week containing `iso`. */
export function weekStart(iso: string) {
  const [y = 0, m = 1, d = 1] = iso.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = domingo
  return addDays(iso, dow === 0 ? -6 : 1 - dow);
}
export const isMonday = (iso: string) => weekStart(iso) === iso;

export const WEEKLY_DIET_GOAL = 5;
export const WEEKLY_WORKOUT_GOAL = 5;

/** Metas semanais do Diário conforme o tipo de pacote. */
export function weeklyMetasGoals(service?: string | null) {
  const s = service ?? "dieta";
  if (s === "treino") return { dietGoal: 0, workoutGoal: WEEKLY_WORKOUT_GOAL };
  return { dietGoal: WEEKLY_DIET_GOAL, workoutGoal: WEEKLY_WORKOUT_GOAL };
}

/** Dias com registro de dieta/treino na semana corrente (segunda → hoje). */
export function weeklyMetasProgress(
  today: string,
  mealDates: string[],
  workoutDates: string[],
  goals: { dietGoal: number; workoutGoal: number },
) {
  const monday = weekStart(today);
  const inWeek = (d: string) => d >= monday && d <= today;
  const dietDone = new Set(mealDates.filter(inWeek)).size;
  const workoutDone = new Set(workoutDates.filter(inWeek)).size;
  const { dietGoal, workoutGoal } = goals;
  const total = dietGoal + workoutGoal;
  const achieved = Math.min(total, dietDone + workoutDone);
  return { monday, dietDone, dietGoal, workoutDone, workoutGoal, achieved, total };
}

/** Weight change vs. the previous record; logs ordered newest first. */
export function weightChange(logs: { logged_on: string; weight_kg: number }[]) {
  if (!logs.length) return null;
  const [last, prev] = logs;
  return { last: last!.logged_on, delta: prev ? Number(last!.weight_kg) - Number(prev.weight_kg) : null };
}

/** Training cycle: "Semana X/Y" counted from the cycle start. */
export function trainingWeek(start: string | null | undefined, weeks: number | null | undefined, today: string) {
  if (!start || !weeks) return null;
  const current = Math.floor(daysBetween(start, today) / 7) + 1;
  return { current, total: weeks, remaining: weeks - current, expired: current > weeks };
}

/**
 * Health: diet days logged and workouts in the last 7 days plus days since last weigh-in.
 * Vermelho: nothing logged in 7 days. Verde: ≥4 diet days, ≥ half of weekly training target and weighed within 8 days.
 */
export function healthStatus(p: { dietDays7: number; workouts7: number; workoutTarget: number; daysSinceWeight: number | null }): Health {
  if (p.dietDays7 === 0 && p.workouts7 === 0) return "vermelho";
  const weighed = p.daysSinceWeight != null && p.daysSinceWeight <= 8;
  if (p.dietDays7 >= 4 && p.workouts7 >= Math.ceil(p.workoutTarget / 2) && weighed) return "verde";
  return "amarelo";
}

export type Adherence = "menos" | "total" | "mais_1_2" | "mais_3";
export const ADHERENCE_OPTIONS: { key: Adherence; label: string; factor: number }[] = [
  { key: "menos", label: "Comi menos do que estava na dieta", factor: 0.9 },
  { key: "total", label: "Consegui seguir 100% da dieta", factor: 1 },
  { key: "mais_1_2", label: "Fiz 1-2 refeições a mais / no lugar do que estava na dieta", factor: 1.05 },
  { key: "mais_3", label: "Fiz 3 ou mais refeições a mais / no lugar do que estava na dieta", factor: 1.1 },
];

/** Weekly kcal = daily diet kcal × 7 × adherence factor; returned as the daily average. Official diet is never changed. */
export function estimatedDailyKcal(dailyDietKcal: number, adherence: Adherence) {
  const f = ADHERENCE_OPTIONS.find((o) => o.key === adherence)!.factor;
  return Math.round((dailyDietKcal * 7 * f) / 7);
}

/** Previous 7 days (oldest first) before `today`. */
export const lastSevenDays = (today: string) => Array.from({ length: 7 }, (_, i) => addDays(today, i - 7));

export type EstimateCheckin = { week_date: string; diet_mode: string; estimated_daily_kcal: number | null };
/**
 * Simplified ("estimativa") check-ins replace the kcal of the 7 days before week_date in the intake chart.
 * Returns the per-day estimate and the covered ranges (from/to, inclusive) for the chart badge.
 */
export type DiaryMetaPeriod = "dia" | "semana" | "mês";
export type DiaryMetaCategory = "dieta" | "treino";
export type DiaryMetaStatus = "done" | "failed" | "pending";

export type DiaryPatientMeta = {
  id: string;
  category: DiaryMetaCategory;
  text: string;
  period: DiaryMetaPeriod;
  status: DiaryMetaStatus;
  /** Definida pelo profissional no perfil do paciente (não entra no anel do carrossel). */
  trainerDefined?: boolean;
};

export type PatientDiaryMetaRow = {
  id: string;
  category: DiaryMetaCategory;
  period: DiaryMetaPeriod;
  body: string;
  sort_order: number;
};

export type PatientDiaryGuidelineRow = {
  id: string;
  category: DiaryMetaCategory;
  body: string;
  sort_order: number;
};

const MAX_COACH_METAS = 24;
const MAX_COACH_GUIDELINES = 24;

/** True when Supabase has not received the patient_diary_* migration yet. */
export function isMissingCoachGoalsTableError(error: { message?: string; code?: string } | null | undefined) {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  const code = error.code ?? "";
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    msg.includes("patient_diary_metas") ||
    msg.includes("patient_diary_guidelines") ||
    msg.includes("schema cache")
  );
}

export function normalizeCoachMetaBody(body: string) {
  return body.trim().slice(0, 500);
}

export function normalizeCoachGuidelineBody(body: string) {
  return body.trim().slice(0, 4000);
}

/** Linhas não vazias para exibição em bullet list. */
export function coachGuidelineBullets(body: string) {
  return body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function coachMetasToDiaryItems(rows: PatientDiaryMetaRow[]): DiaryPatientMeta[] {
  return [...rows]
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
    .map((row) => ({
      id: `coach:${row.id}`,
      category: row.category,
      text: row.body.trim(),
      period: row.period,
      status: "pending" as const,
      trainerDefined: true,
    }));
}

export function mergeDiaryPatientMetas(
  auto: { dieta: DiaryPatientMeta[]; treino: DiaryPatientMeta[] },
  coach: { dieta: DiaryPatientMeta[]; treino: DiaryPatientMeta[] },
) {
  return {
    dieta: [...auto.dieta, ...coach.dieta],
    treino: [...auto.treino, ...coach.treino],
  };
}

export type CoachMetaDraft = { id?: string; category: DiaryMetaCategory; period: DiaryMetaPeriod; body: string };
export type CoachGuidelineDraft = { id?: string; category: DiaryMetaCategory; body: string };

export function validateCoachMetasDraft(rows: CoachMetaDraft[]) {
  if (rows.length > MAX_COACH_METAS) return `No máximo ${MAX_COACH_METAS} metas.`;
  for (const row of rows) {
    const body = normalizeCoachMetaBody(row.body);
    if (!body) return "Preencha o texto de todas as metas ou remova a linha vazia.";
    if (row.category !== "dieta" && row.category !== "treino") return "Categoria inválida.";
    if (row.period !== "dia" && row.period !== "semana" && row.period !== "mês") return "Período inválido.";
  }
  return null;
}

export function validateCoachGuidelinesDraft(rows: CoachGuidelineDraft[]) {
  if (rows.length > MAX_COACH_GUIDELINES) return `No máximo ${MAX_COACH_GUIDELINES} diretrizes.`;
  for (const row of rows) {
    const body = normalizeCoachGuidelineBody(row.body);
    if (!body) return "Preencha o texto de todas as diretrizes ou remova a linha vazia.";
    if (!coachGuidelineBullets(body).length) return "Cada diretriz precisa de ao menos uma linha.";
    if (row.category !== "dieta" && row.category !== "treino") return "Categoria inválida.";
  }
  return null;
}

export type DiaryMetasContext = {
  today: string;
  serviceType?: string | null;
  weightKg: number | null;
  weightGoalTargetKg: number | null;
  weightGoalWeeklyKg: number | null;
  monthWeightDeltaKg: number | null;
  waterGoalMl: number;
  todayWaterMl: number;
  todayFatG: number;
  fatTargetG: number;
  plannedMealsPerDay: number;
  mealLogCountByDate: Record<string, number>;
  workoutDates: string[];
};

function weekDaysTo(today: string) {
  const monday = weekStart(today);
  const out: string[] = [];
  for (let d = monday; d <= today; d = addDays(d, 1)) out.push(d);
  return out;
}

function fmtKg(n: number) {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

function fmtLiters(ml: number) {
  const l = ml / 1000;
  return Number.isInteger(l) ? `${l}l` : `${l.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}l`;
}

/** Metas ativas do Diário (somente leitura) derivadas do plano e metas do treinador. */
export function buildDiaryPatientMetas(ctx: DiaryMetasContext): { dieta: DiaryPatientMeta[]; treino: DiaryPatientMeta[] } {
  const goals = weeklyMetasGoals(ctx.serviceType);
  const weekDays = weekDaysTo(ctx.today);
  const mealDays = new Set(Object.keys(ctx.mealLogCountByDate).filter((d) => weekDays.includes(d) && ctx.mealLogCountByDate[d]! > 0));
  const workoutDays = new Set(ctx.workoutDates.filter((d) => weekDays.includes(d)));
  const dieta: DiaryPatientMeta[] = [];
  const treino: DiaryPatientMeta[] = [];

  const maintenance =
    ctx.weightGoalWeeklyKg != null && Math.abs(Number(ctx.weightGoalWeeklyKg)) < 0.35;
  const targetKg = ctx.weightGoalTargetKg != null ? Number(ctx.weightGoalTargetKg) : null;
  if (targetKg != null || maintenance) {
    const label = targetKg != null
      ? `Atingir o peso de ${fmtKg(targetKg)}kg`
      : `Manter o peso (${ctx.weightKg != null ? `${fmtKg(ctx.weightKg)}kg` : "—"})`;
    let status: DiaryMetaStatus = "pending";
    if (ctx.weightKg != null) {
      if (targetKg != null && Math.abs(ctx.weightKg - targetKg) <= 0.5) status = "done";
      else if (maintenance && ctx.monthWeightDeltaKg != null && Math.abs(ctx.monthWeightDeltaKg) <= 1) status = "done";
    }
    dieta.push({ id: "weight-month", category: "dieta", text: label, period: "mês", status });
  }

  if (ctx.waterGoalMl > 0) {
    let status: DiaryMetaStatus = "pending";
    if (ctx.todayWaterMl >= ctx.waterGoalMl) status = "done";
    dieta.push({
      id: "water-day",
      category: "dieta",
      text: `Beber ao menos ${fmtLiters(ctx.waterGoalMl)} de água`,
      period: "dia",
      status,
    });
  }

  if (goals.dietGoal > 0) {
    const done = mealDays.size >= goals.dietGoal;
    dieta.push({
      id: "meal-log-week",
      category: "dieta",
      text: `Registrar ao menos ${goals.dietGoal} refeições previstas no plano`,
      period: "semana",
      status: done ? "done" : "pending",
    });
  }

  if (goals.dietGoal > 0 && ctx.plannedMealsPerDay > 0) {
    let status: DiaryMetaStatus = "done";
    for (const day of weekDays) {
      const logged = ctx.mealLogCountByDate[day] ?? 0;
      if (logged >= ctx.plannedMealsPerDay) continue;
      if (day < ctx.today) {
        status = "failed";
        break;
      }
      status = "pending";
    }
    dieta.push({
      id: "no-skip-week",
      category: "dieta",
      text: "Não pular nenhuma refeição",
      period: "semana",
      status,
    });
  }

  if (ctx.fatTargetG > 0) {
    let status: DiaryMetaStatus = "pending";
    if (ctx.todayFatG > ctx.fatTargetG) status = "failed";
    else if (ctx.todayFatG > 0) status = "done";
    dieta.push({
      id: "fat-day",
      category: "dieta",
      text: "Não ultrapassar o limite de ingestão de gorduras",
      period: "dia",
      status,
    });
  }

  if (goals.workoutGoal > 0) {
    const done = workoutDays.size >= goals.workoutGoal;
    treino.push({
      id: "workout-week",
      category: "treino",
      text: `Realizar ao menos ${goals.workoutGoal} treinos`,
      period: "semana",
      status: done ? "done" : "pending",
    });
  }

  return { dieta, treino };
}

/** Totais da caixa Metas do carrossel a partir das metas ativas do diário. */
export function diaryMetasCarouselStats(metas: { dieta: DiaryPatientMeta[]; treino: DiaryPatientMeta[] }) {
  const tracked = (list: DiaryPatientMeta[]) => list.filter((m) => !m.trainerDefined);
  const dieta = tracked(metas.dieta);
  const treino = tracked(metas.treino);
  const dietDone = dieta.filter((m) => m.status === "done").length;
  const dietGoal = dieta.length;
  const workoutDone = treino.filter((m) => m.status === "done").length;
  const workoutGoal = treino.length;
  return {
    dietDone,
    dietGoal,
    workoutDone,
    workoutGoal,
    achieved: dietDone + workoutDone,
    total: dietGoal + workoutGoal,
  };
}

export function checkinEstimates(checkins: EstimateCheckin[]) {
  const days = new Map<string, number>();
  const ranges: { from: string; to: string; kcal: number }[] = [];
  for (const c of [...checkins].sort((a, b) => a.week_date.localeCompare(b.week_date))) {
    if (c.diet_mode !== "estimativa" || !c.estimated_daily_kcal) continue;
    const ds = lastSevenDays(c.week_date);
    for (const d of ds) days.set(d, Math.round(Number(c.estimated_daily_kcal)));
    ranges.push({ from: ds[0]!, to: ds[6]!, kcal: Math.round(Number(c.estimated_daily_kcal)) });
  }
  return { days, ranges };
}
