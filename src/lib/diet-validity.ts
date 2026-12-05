export type DietStatus = "ativo" | "agendado" | "vencido" | "inativo";

/** Effective status of a plan from its manual switch and validity dates (YYYY-MM-DD). */
export function dietStatus(d: { is_active: boolean; start_date?: string | null; end_date?: string | null }, today = new Date()): DietStatus {
  if (!d.is_active) return "inativo";
  const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (d.start_date && t < d.start_date) return "agendado";
  if (d.end_date && t > d.end_date) return "vencido";
  return "ativo";
}
