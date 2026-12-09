import { isMonday, weekStart } from "@/lib/monitoring";

export type DiaryProgressGranularity = "dia" | "semana" | "mes";

export type DiaryProgressInput = { date: string; value: number | null; meta?: number | null };

export type DiaryProgressRow = {
  key: string;
  tickLabel: string;
  value: number | null;
  meta: number | null;
};

const ddMm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const mmYy = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(2, 4)}`;

function reduceValues(values: number[], mode: "sum" | "avg") {
  if (!values.length) return null;
  if (mode === "sum") return Math.round(values.reduce((a, b) => a + b, 0));
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

/** Dia → um ponto por dia (rótulo na segunda); Semana → barra por semana (rótulo no mês); Mês → barra por mês (rótulo no ano). */
export function aggregateDiaryProgress(
  points: DiaryProgressInput[],
  granularity: DiaryProgressGranularity,
  mode: "sum" | "avg" = "avg",
): DiaryProgressRow[] {
  const sorted = [...points]
    .filter((p) => p.value != null || p.meta != null)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length) return [];

  if (granularity === "dia") {
    return sorted.map((p) => ({
      key: p.date,
      tickLabel: isMonday(p.date) ? ddMm(p.date) : "",
      value: p.value,
      meta: p.meta ?? null,
    }));
  }

  if (granularity === "semana") {
    const weeks = new Map<string, { values: number[]; metas: number[] }>();
    for (const p of sorted) {
      const monday = weekStart(p.date);
      const bucket = weeks.get(monday) ?? { values: [], metas: [] };
      if (p.value != null) bucket.values.push(p.value);
      if (p.meta != null) bucket.metas.push(p.meta);
      weeks.set(monday, bucket);
    }
    let prevMonth = "";
    return [...weeks.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([monday, bucket]) => {
        const month = monday.slice(0, 7);
        const tickLabel = month !== prevMonth ? mmYy(monday) : "";
        prevMonth = month;
        return {
          key: monday,
          tickLabel,
          value: reduceValues(bucket.values, mode),
          meta: bucket.metas.length ? bucket.metas[bucket.metas.length - 1]! : null,
        };
      });
  }

  const months = new Map<string, { values: number[]; metas: number[] }>();
  for (const p of sorted) {
    const month = p.date.slice(0, 7);
    const bucket = months.get(month) ?? { values: [], metas: [] };
    if (p.value != null) bucket.values.push(p.value);
    if (p.meta != null) bucket.metas.push(p.meta);
    months.set(month, bucket);
  }
  let prevYear = "";
  return [...months.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ym, bucket]) => {
      const year = ym.slice(0, 4);
      const tickLabel = year !== prevYear ? year : "";
      prevYear = year;
      return {
        key: `${ym}-01`,
        tickLabel,
        value: reduceValues(bucket.values, mode),
        meta: bucket.metas.length ? bucket.metas[bucket.metas.length - 1]! : null,
      };
    });
}