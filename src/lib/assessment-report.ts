/** Browser-safe rules for the comparative physical-assessment report. */
export type ReportAssessment = { id: string; assessed_on: string; weight_kg: number | null; body_fat_pct: number | null; circumferences: unknown; skinfolds: unknown; photos: string[] };

export function composition(a: Pick<ReportAssessment, "weight_kg" | "body_fat_pct">) {
  if (a.weight_kg == null || a.body_fat_pct == null) return { fat: null as number | null, lean: null as number | null };
  const fat = (Number(a.weight_kg) * Number(a.body_fat_pct)) / 100;
  return { fat, lean: Number(a.weight_kg) - fat };
}

export function daysBetween(a: string, b: string) {
  return Math.round(Math.abs(new Date(b + "T12:00").getTime() - new Date(a + "T12:00").getTime()) / 86400000);
}

/** Older assessment first. */
export function orderPair<T extends { assessed_on: string }>(x: T, y: T): [T, T] {
  return x.assessed_on <= y.assessed_on ? [x, y] : [y, x];
}

/** For body composition, lower is better except lean mass. */
export function deltaTone(d: number | null, higherIsBetter = false): "good" | "bad" | "neutral" {
  if (d == null || Math.abs(d) < 0.05) return "neutral";
  return (d > 0) === higherIsBetter ? "good" : "bad";
}
