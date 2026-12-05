import type { Macros } from "./nutrition";

export const SUPPORT_WHATSAPP = "555198032055";
export const supportWhatsappUrl = (text = "Olá! Preciso de ajuda com o app.") => `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(text)}`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type LogRow = { log_date?: string; created_at?: string; items?: { food_id?: string }[] | null };

/** Rows must be ordered newest first. "frequentes" = most logged; "recentes" = most recently logged. */
export function rankFoodIds(rows: LogRow[], mode: "frequentes" | "recentes", limit = 20): string[] {
  const count = new Map<string, number>();
  const order: string[] = [];
  for (const row of rows) for (const it of row.items ?? []) {
    const id = it.food_id;
    if (!id || !UUID_RE.test(id)) continue;
    if (!count.has(id)) order.push(id);
    count.set(id, (count.get(id) ?? 0) + 1);
  }
  if (mode === "recentes") return order.slice(0, limit);
  return [...order].sort((a, b) => (count.get(b)! - count.get(a)!) || order.indexOf(a) - order.indexOf(b)).slice(0, limit);
}

export function macroDiff(a: Macros, b: Macros) {
  return { kcal: a.kcal - b.kcal, protein: a.protein - b.protein, carbs: a.carbs - b.carbs, fat: a.fat - b.fat };
}
