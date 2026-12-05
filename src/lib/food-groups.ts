// Grupos de preparo: alimentos com o mesmo group_key são preparados juntos (ex.: tapioca + ovo).
const COLORS = ["border-chart-1", "border-chart-2", "border-chart-3", "border-chart-4", "border-chart-5"];

/** Retorna a classe de borda para cada group_key, na ordem em que aparecem na refeição. */
export function groupClasses(items: { group_key?: string | null }[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const i of items) {
    if (i.group_key && !map.has(i.group_key)) map.set(i.group_key, COLORS[map.size % COLORS.length]!);
  }
  return map;
}

/** Ordena mantendo os itens do mesmo grupo juntos, na posição do primeiro item do grupo. */
export function orderByGroup<T extends { position: number; group_key?: string | null }>(items: T[]): T[] {
  const sorted = [...items].sort((a, b) => a.position - b.position);
  const out: T[] = [];
  const done = new Set<string>();
  for (const i of sorted) {
    if (!i.group_key) { out.push(i); continue; }
    if (done.has(i.group_key)) continue;
    done.add(i.group_key);
    out.push(...sorted.filter((x) => x.group_key === i.group_key));
  }
  return out;
}
