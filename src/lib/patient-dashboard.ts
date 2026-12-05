// Browser-safe rules for the professional "Dashboard de pacientes".
export type AccessStatus = "ativo" | "pendente" | "inativo";
export type PaymentStatus = "em_dia" | "a_vencer" | "em_atraso";
export type ServiceType = "dieta_treino" | "dieta" | "treino";
export type BillingCycle = "mensal" | "trimestral" | "semestral";

export const SERVICE_LABELS: Record<ServiceType, string> = { dieta_treino: "Dieta + Treino", dieta: "Apenas Dieta", treino: "Apenas Treino" };
export const CYCLE_LABELS: Record<BillingCycle, string> = { mensal: "Mensal", trimestral: "Trimestral", semestral: "Semestral" };
export const CYCLE_MONTHS: Record<BillingCycle, number> = { mensal: 1, trimestral: 3, semestral: 6 };
export const PAYMENT_LABELS: Record<PaymentStatus, string> = { em_dia: "Em dia", a_vencer: "A vencer", em_atraso: "Em atraso" };
export const ACCESS_LABELS: Record<AccessStatus, string> = { ativo: "Ativo", pendente: "Acesso pendente", inativo: "Inativo" };

const DAY = 86_400_000;
const parse = (iso: string) => { const [y = 0, m = 1, d = 1] = iso.slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, d); };
export const todayISO = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
export const daysBetween = (from: string, to: string) => Math.round((parse(to) - parse(from)) / DAY);
export const addDays = (iso: string, n: number) => new Date(parse(iso) + n * DAY).toISOString().slice(0, 10);

export function feedbackDates(startDate: string) {
  return { feedback_15d_date: addDays(startDate, 15), feedback_30d_date: addDays(startDate, 30) };
}

export function accessStatus(hasUser: boolean, hasActivePlan: boolean): AccessStatus {
  if (!hasUser) return "pendente";
  return hasActivePlan ? "ativo" : "inativo";
}

/** Due date passed → em atraso; due within 7 days → a vencer; otherwise em dia. */
export function paymentStatus(dueDate: string | null | undefined, today: string): PaymentStatus {
  if (!dueDate) return "em_dia";
  const d = daysBetween(today, dueDate);
  if (d < 0) return "em_atraso";
  if (d <= 7) return "a_vencer";
  return "em_dia";
}

export type Deadline = { kind: "fb15" | "fb30" | "plan"; days: number; label: string };

const countdown = (prefix: string, days: number) => (days === 0 ? `${prefix} HOJE!` : days < 0 ? `${prefix} atrasado ${-days}d` : `${prefix} em ${days} dia${days === 1 ? "" : "s"}`);

/** Priority: FB 15d, then FB 30d, then plan end — skipping events already more than 0 days past only for the plan end. */
export function nextDeadline(p: { feedback_15d_date?: string | null; feedback_30d_date?: string | null; plan_end?: string | null }, today: string): Deadline | null {
  if (p.feedback_15d_date) {
    const d = daysBetween(today, p.feedback_15d_date);
    if (d >= 0) return { kind: "fb15", days: d, label: countdown("FB 15d", d) };
  }
  if (p.feedback_30d_date) {
    const d = daysBetween(today, p.feedback_30d_date);
    if (d >= 0) return { kind: "fb30", days: d, label: countdown("FB 30d", d) };
  }
  if (p.plan_end) {
    const d = daysBetween(today, p.plan_end);
    if (d >= 0) return { kind: "plan", days: d, label: d === 0 ? "Vence HOJE!" : `Vence em ${d} dia${d === 1 ? "" : "s"}` };
  }
  return null;
}

/** Feedback considered pending when its date is today or already passed within its 15-day window. */
export function feedbackPending(date: string | null | undefined, today: string) {
  if (!date) return false;
  const d = daysBetween(today, date);
  return d <= 0 && d > -15;
}

export function monthlyValue(price: number | null | undefined, cycle: string | null | undefined) {
  const months = CYCLE_MONTHS[(cycle as BillingCycle) ?? "mensal"] ?? 1;
  return Number(price ?? 0) / months;
}

/** Accrual: spreads the contract price evenly across its months from the start date. Returns month (YYYY-MM) → value. */
export function accrualSchedule(price: number | null | undefined, cycle: string | null | undefined, startDate: string | null | undefined): { month: string; value: number }[] {
  if (!startDate || !price) return [];
  const months = CYCLE_MONTHS[(cycle as BillingCycle) ?? "mensal"] ?? 1;
  const [y = 0, m = 1] = startDate.slice(0, 10).split("-").map(Number);
  const share = Math.floor((Number(price) / months) * 100) / 100;
  return Array.from({ length: months }, (_, i) => {
    const idx = (m - 1) + i;
    return { month: `${y + Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`, value: share };
  });
}

/** Accrued revenue for a given month (YYYY-MM) for one contract. */
export function accruedInMonth(price: number | null | undefined, cycle: string | null | undefined, startDate: string | null | undefined, month: string) {
  return accrualSchedule(price, cycle, startDate).find((s) => s.month === month)?.value ?? 0;
}

/** Attention score for the patient list: lower = higher on the list. */
export function attentionRank(p: { feedback_15d_date?: string | null; feedback_30d_date?: string | null; plan_end?: string | null }, today: string): number {
  const fb = [p.feedback_15d_date, p.feedback_30d_date].filter(Boolean).map((d) => daysBetween(today, d!));
  if (fb.some((d) => d <= 0 && d > -15)) return 0; // feedback due today / overdue
  if (fb.some((d) => d > 0 && d <= 3)) return 1; // feedback within 3 days
  if (p.plan_end) {
    const d = daysBetween(today, p.plan_end);
    if (d < 0 && d >= -30) return 2; // plan expired recently
    if (d >= 0 && d <= 7) return 3; // plan expiring in a week
  }
  return 9;
}

export function reminderVisibleOn(r: { show_on: string; repeat_days?: number | null; dismissed_on?: string | null }, date: string) {
  if (r.dismissed_on && r.dismissed_on <= date) return false;
  const d = daysBetween(r.show_on, date);
  if (d === 0) return true;
  if (d > 0 && r.repeat_days && r.repeat_days > 0) return d % r.repeat_days === 0;
  return false;
}

export function messageTemplate(name: string, deadline: Deadline | null, payment: PaymentStatus) {
  const first = name.split(" ")[0];
  if (payment === "em_atraso") return `Olá, ${first}! Tudo bem? Notei que a renovação do seu plano está pendente. Me avisa quando puder para seguirmos com o acompanhamento. 💪`;
  if (deadline?.kind === "fb15" || deadline?.kind === "fb30") {
    const n = deadline.kind === "fb15" ? "15" : "30";
    return `Olá, ${first}! ${deadline.days === 0 ? "Hoje" : `Em ${deadline.days} dia(s)`} é o dia do seu feedback de ${n} dias. Envie peso, fotos e como foi a adesão à dieta/treino. 📋`;
  }
  if (deadline?.kind === "plan" || payment === "a_vencer") return `Olá, ${first}! Seu plano está chegando ao fim. Vamos renovar para continuar evoluindo? 🚀`;
  return `Olá, ${first}! Passando para saber como está indo a dieta e o treino. Qualquer dúvida estou à disposição!`;
}

/** Plans that include training get workouts only from the training app; diet-only patients may log manually. */
export function allowsManualWorkouts(service?: string | null): boolean {
  return (service ?? "dieta") === "dieta";
}

/** Patient-list priority: 1 urgent feedback (overdue ≤15d or due ≤7d, soonest first), 2 overdue payment, 3 other active, 4 not active, 5 blocked. */
export function listPriority(p: { blocked: boolean; access: AccessStatus; pay: PaymentStatus; feedback_15d_date?: string | null; feedback_30d_date?: string | null }, today: string): { tier: number; days: number } {
  if (p.blocked) return { tier: 5, days: 0 };
  if (p.access !== "ativo") return { tier: 4, days: 0 };
  const fb = [p.feedback_15d_date, p.feedback_30d_date].filter(Boolean).map((d) => daysBetween(today, d!)).filter((d) => d > -15 && d <= 7);
  if (fb.length) return { tier: 1, days: Math.min(...fb) };
  if (p.pay === "em_atraso") return { tier: 2, days: 0 };
  return { tier: 3, days: 0 };
}
