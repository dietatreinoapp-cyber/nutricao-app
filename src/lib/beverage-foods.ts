// Heurística browser-safe para listar bebidas no dicionário de alimentos (sem categoria dedicada na base).
export function isBeverageFoodName(name: string): boolean {
  const n = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (/\b(bebida|suco|refrigerante|isotonica|isotônico|energetico|energético|achocolatado|capuccino|cappuccino|espresso|expresso|latte|mocha|cerveja|vinho|whisky|vodka|smoothie|shake)\b/.test(n)) {
    return true;
  }
  if (/\b(cafe|café|cha|chá|mate|leite|coca|pepsi|fanta|sprite|guarana|guaraná|cola)\b/.test(n)) return true;
  if (n === "agua" || n === "água") return false;
  if (n.startsWith("suco ") || n.startsWith("café") || n.startsWith("cafe ")) return true;
  return false;
}

/** Favorites first, then alphabetical (picker/search in Outras bebidas). */
export function sortFoodsFavoritesFirst<T extends { id: string; name: string }>(foods: T[], favoriteIds: ReadonlySet<string>) {
  return [...foods].sort((a, b) => {
    const aFav = favoriteIds.has(a.id);
    const bFav = favoriteIds.has(b.id);
    if (aFav !== bFav) return aFav ? -1 : 1;
    return a.name.localeCompare(b.name, "pt-BR");
  });
}

export function isPlainWaterName(name: string): boolean {
  const n = name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  return n === "agua" || n === "água" || /^agua\s*,?\s*/.test(n) && n.includes("mineral");
}