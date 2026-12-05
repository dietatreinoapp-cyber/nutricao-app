import { createServerFn } from "@tanstack/react-start";
import { mapOffHit, type BrandedFood } from "./branded-foods";
import { searchRestaurantFoods } from "./restaurant-foods";

// Read-only proxy to the public Open Food Facts search (Brazilian products only).
export const searchBrandedFoods = createServerFn({ method: "GET" })
  .inputValidator((d: { q: string }) => ({ q: String(d?.q ?? "").slice(0, 80).trim() }))
  .handler(async ({ data }): Promise<{ items: BrandedFood[]; error?: string }> => {
    if (data.q.length < 2) return { items: [] };
    // Global search (fast-food chains like McDonald's aren't tagged as Brazil).
    const q = data.q.replace(/"/g, "");
    const fetchHits = async (query: string) => {
      const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=25&langs=pt,en&fields=code,product_name,brands,nutriments,serving_size,serving_quantity`;
      const res = await fetch(url, { headers: { "User-Agent": "CaioCorreaGoulart-Nutricao/1.0" } });
      if (!res.ok) return null;
      const json = (await res.json()) as { hits?: unknown[] };
      return (json.hits ?? []).map((h) => mapOffHit(h as never)).filter((x): x is BrandedFood => !!x);
    };
    try {
      // Plain full-text search and prefix search (partial words while typing), merged.
      const words = q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
      const prefixQ = words.length ? words.map((w, i) => (i === words.length - 1 ? `product_name.en:${w}*` : `product_name.en:${w}`)).join(" AND ") : "";
      const [plain, prefix] = await Promise.all([fetchHits(q), prefixQ ? fetchHits(prefixQ).catch(() => null) : Promise.resolve(null)]);
      const local = searchRestaurantFoods(q);
      if (!plain && !prefix && !local.length) return { items: [], error: "Busca de marcas indisponível" };
      const seen = new Set<string>();
      const items = [...local, ...(prefix ?? []), ...(plain ?? [])].filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true))).slice(0, 25);
      return { items };
    } catch (e) {
      console.error("OFF search failed", e);
      return { items: [], error: "Busca de marcas indisponível" };
    }
  });
