// Browser-safe billing rules: installments, charge status, churn reasons, WhatsApp links.
import { addDays } from "./patient-dashboard";
export type PaymentMethod = "credito" | "pix" | "boleto" | "dinheiro";
export type ChargeStatus = "faturado" | "a_faturar" | "recebido";

export const METHOD_LABELS: Record<PaymentMethod, string> = { credito: "Cartão de crédito", pix: "Pix", boleto: "Boleto", dinheiro: "Dinheiro" };
export const CHARGE_LABELS: Record<ChargeStatus, string> = { faturado: "Faturado", a_faturar: "A faturar", recebido: "Recebido" };
export const CHURN_REASONS = ["Preço", "Falta de resultado", "Falta de tempo", "Mudou de profissional", "Financeiro pessoal", "Pausa temporária", "Outro"] as const;

const addMonths = (iso: string, n: number) => {
  const [y = 0, m = 1, d = 1] = iso.slice(0, 10).split("-").map(Number);
  const idx = m - 1 + n;
  const yy = y + Math.floor(idx / 12), mm = (idx % 12) + 1;
  const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
};

/** Credit card charges are billed immediately; Pix/Boleto/Dinheiro wait for manual confirmation. */
export const initialChargeStatus = (method: string): ChargeStatus => (method === "credito" ? "faturado" : "a_faturar");

/** Splits total into monthly installments starting at startDate; the last one absorbs rounding cents. */
export function buildInstallments(total: number, count: number, startDate: string, method: string) {
  const n = Math.max(1, Math.floor(count || 1));
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  return Array.from({ length: n }, (_, i) => ({
    installment_number: i + 1,
    installments_total: n,
    due_date: addMonths(startDate, i),
    amount: (i === n - 1 ? cents - base * (n - 1) : base) / 100,
    method,
    status: initialChargeStatus(method),
  }));
}

/** A charge needs attention when not received and due today/past (unless snoozed past today). */
export function chargeNeedsAttention(c: { status: string; due_date: string; snoozed_until?: string | null }, today: string) {
  if (c.status === "recebido" || c.status === "faturado") return false;
  if (c.snoozed_until && c.snoozed_until > today) return false;
  return c.due_date <= today;
}

/** Patient has a pending charge (tag "Cobrança pendente"): any unpaid manual charge already due. */
export const hasPendingCharge = (charges: { status: string; due_date: string }[], today: string) =>
  charges.some((c) => c.status === "a_faturar" && c.due_date <= today);

export function validatePatientReference(f: { plan_price: string; service_type: string }): string | null {
  if (!f.service_type) return "Informe o tipo de serviço.";
  const v = Number(String(f.plan_price).replace(",", "."));
  if (!f.plan_price || !(v > 0)) return "Informe o valor de referência do plano.";
  return null;
}

export function validatePlan(f: { plan_start_date: string; plan_end_date: string; plan_price: string; service_type: string }): string | null {
  if (!f.service_type) return "Informe o tipo de serviço.";
  if (!f.plan_start_date) return "Informe o início do plano.";
  if (!f.plan_end_date) return "Informe o fim do plano.";
  if (f.plan_end_date < f.plan_start_date) return "O fim do plano deve ser depois do início.";
  const v = Number(String(f.plan_price).replace(",", "."));
  if (!f.plan_price || !(v > 0)) return "Informe o valor total do plano.";
  return null;
}

export function whatsappLink(phone: string | null | undefined, message: string) {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length <= 11) digits = `55${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export const chargeMessage = (name: string, amount: number, due: string) =>
  `Olá, ${name.split(" ")[0]}! Tudo bem? Passando para lembrar da parcela de ${amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} com vencimento em ${due.split("-").reverse().join("/")}. Assim que fizer o Pix, me avisa por aqui. 🙏`;

export const LEAD_SOURCES: Record<string, string> = { instagram: "Instagram", indicacao: "Indicação", google: "Google", evento: "Evento", outro: "Outro" };
export const LEAD_STATUS: Record<string, string> = { novo: "Novo", em_contato: "Em contato", proposta: "Proposta enviada", fechou: "Fechou", perdido: "Perdido" };
/** Leads to contact today: open (not closed/lost) with next contact today or earlier. */
export const leadDueToday = (l: { status: string; next_contact_date?: string | null }, today: string) =>
  !!l.next_contact_date && l.next_contact_date <= today && l.status !== "fechou" && l.status !== "perdido";

export type FinancialCharge = {
  patient_id: string;
  due_date: string;
  paid_on?: string | null;
  amount: number | string;
  status: string;
};

const moneySum = (rows: FinancialCharge[]) => rows.reduce((sum, row) => sum + Number(row.amount), 0);

/** Revenue allocated to a month by installment due date; open manual payments are not billed yet. */
export function billedInMonth(charges: FinancialCharge[], month: string) {
  return moneySum(charges.filter((c) => c.due_date.slice(0, 7) === month && c.status !== "a_faturar"));
}

/** Cash/card received in the month: manual receipts by paid date and card billing by competence. */
export function receivedInMonth(charges: FinancialCharge[], month: string) {
  return moneySum(charges.filter((c) =>
    (c.status === "recebido" && c.paid_on?.slice(0, 7) === month)
    || (c.status === "faturado" && c.due_date.slice(0, 7) === month)
  ));
}

export const openChargesTotal = (charges: FinancialCharge[]) => moneySum(charges.filter((c) => c.status === "a_faturar"));

/** Contracted installments due in the next 30 days, excluding receipts already confirmed manually. */
export function revenueNext30Days(charges: FinancialCharge[], today: string) {
  const limit = addDays(today, 30);
  return moneySum(charges.filter((c) => c.status !== "recebido" && c.due_date >= today && c.due_date <= limit));
}

export type FinancialPlan = {
  id: string;
  patient_id: string;
  start_date: string;
  end_date: string;
};

/** Renewal and retention are based on consecutive financial cycles, never on the patient's latest plan alone. */
export function financialRenewalStats(plans: FinancialPlan[], today: string) {
  const byPatient = new Map<string, FinancialPlan[]>();
  for (const plan of plans) byPatient.set(plan.patient_id, [...(byPatient.get(plan.patient_id) ?? []), plan]);
  let endedCycles = 0;
  let renewedCycles = 0;
  let patientsWithEndedCycle = 0;
  let retainedPatients = 0;
  for (const cycles of byPatient.values()) {
    const ended = cycles.filter((p) => p.end_date < today);
    if (!ended.length) continue;
    patientsWithEndedCycle += 1;
    let latestEndedWasRenewed = false;
    const latestEnd = ended.map((p) => p.end_date).sort().at(-1)!;
    for (const cycle of ended) {
      endedCycles += 1;
      const renewed = cycles.some((other) => other.id !== cycle.id && other.end_date > cycle.end_date && other.start_date >= cycle.start_date);
      if (renewed) renewedCycles += 1;
      if (cycle.end_date === latestEnd) latestEndedWasRenewed = renewed;
    }
    if (latestEndedWasRenewed) retainedPatients += 1;
  }
  return {
    endedCycles,
    renewedCycles,
    renewalRate: endedCycles ? renewedCycles / endedCycles : 0,
    patientsWithEndedCycle,
    retainedPatients,
    retentionRate: patientsWithEndedCycle ? retainedPatients / patientsWithEndedCycle : 0,
  };
}
