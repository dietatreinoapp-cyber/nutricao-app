// Browser-safe helpers for branded (Open Food Facts) products. Macros are per 100 g.
export type BrandedFood = { id: string; code: string; name: string; brand: string | null; kcal: number; carbs: number; protein: number; fat: number; fiber: number; servingGrams: number | null; servingLabel: string | null };

type OffHit = { code?: string; product_name?: string; brands?: string[] | string; nutriments?: Record<string, number | undefined>; serving_size?: string; serving_quantity?: number | string };

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0);

export function mapOffHit(h: OffHit): BrandedFood | null {
  const name = h.product_name?.trim();
  const nu = h.nutriments ?? {};
  if (!h.code || !name) return null;
  let kcal = n(nu["energy-kcal_100g"]);
  if (!kcal && nu["energy-kj_100g"]) kcal = n((nu["energy-kj_100g"] as number) / 4.184);
  if (!kcal) return null;
  const brand = (Array.isArray(h.brands) ? h.brands[0] : h.brands?.split(",")[0])?.trim() || null;
  const sq = Number(h.serving_quantity);
  const servingGrams = Number.isFinite(sq) && sq > 0 && sq < 5000 ? Math.round(sq) : null;
  return { id: `off:${h.code}`, code: h.code, name, brand, kcal, carbs: n(nu["carbohydrates_100g"]), protein: n(nu["proteins_100g"]), fat: n(nu["fat_100g"]), fiber: n(nu["fiber_100g"]), servingGrams, servingLabel: servingGrams ? h.serving_size?.trim() || `${servingGrams} g` : null };
}

/** Display/stored name: "Produto (Marca)". */
export const brandedLabel = (f: { name: string; brand: string | null }) => (f.brand && !f.name.toLowerCase().includes(f.brand.toLowerCase()) ? `${f.name} (${f.brand})` : f.name);

/** Quick YAZIO-style tags for a food per 100 g. */
export function foodTags(f: { kcal: number; protein: number; fat: number }): { label: string; tone: "good" | "warn" }[] {
  const t: { label: string; tone: "good" | "warn" }[] = [];
  if (f.protein >= 15) t.push({ label: "Rico em proteína", tone: "good" });
  if (f.fat <= 3) t.push({ label: "Pouca gordura", tone: "good" });
  else if (f.fat >= 17.5) t.push({ label: "Rico em gordura", tone: "warn" });
  if (f.kcal >= 250) t.push({ label: "Rico em calorias", tone: "warn" });
  return t;
}
