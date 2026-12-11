export type WaterHistoryMode = "dia" | "semana" | "mes";

export type WaterHistoryBar = {
  key: string;
  label: string;
  tick: boolean;
  value: number;
};

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monday = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/** Builds daily, weekly or monthly water bars and keeps axis labels safely spaced. */
export function buildWaterBars(
  rows: { log_date: string; water_ml: number }[],
  mode: WaterHistoryMode,
  today = new Date(),
  monthTickStep = 1,
): WaterHistoryBar[] {
  const byDay = new Map(rows.map((r) => [r.log_date, Number(r.water_ml) || 0]));
  const out: WaterHistoryBar[] = [];

  if (mode === "dia") {
    const start = monday(today);
    start.setDate(start.getDate() - 28);
    for (let d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
      out.push({ key: iso(d), label: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`, tick: d.getDay() === 1, value: byDay.get(iso(d)) ?? 0 });
    }
  } else if (mode === "semana") {
    const start = monday(today);
    start.setDate(start.getDate() - 7 * 25);
    const weekStarts: Date[] = [];
    for (let w = new Date(start); w <= today; w.setDate(w.getDate() + 7)) weekStarts.push(new Date(w));

    // Month changes can happen on consecutive Mondays. Keep at least three bars
    // between labels so adjacent month names never overlap on narrow screens.
    const labeled = new Set<number>();
    let lastLabeled = -Infinity;
    for (let i = 0; i < weekStarts.length; i++) {
      const month = weekStarts[i]!.getMonth();
      const previousMonth = i > 0 ? weekStarts[i - 1]!.getMonth() : -1;
      if (month === previousMonth || i - lastLabeled < 3) continue;
      labeled.add(i);
      lastLabeled = i;
    }

    weekStarts.forEach((w, index) => {
      let sum = 0;
      let n = 0;
      for (let i = 0; i < 7; i++) {
        const d = new Date(w);
        d.setDate(d.getDate() + i);
        if (d > today) break;
        sum += byDay.get(iso(d)) ?? 0;
        n++;
      }
      out.push({ key: iso(w), label: MONTHS[w.getMonth()]!, tick: labeled.has(index), value: n ? Math.round(sum / n) : 0 });
    });
  } else {
    const step = Math.max(1, Math.round(monthTickStep));
    for (let i = 11; i >= 0; i--) {
      const first = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const last = i === 0 ? today : new Date(first.getFullYear(), first.getMonth() + 1, 0);
      let sum = 0;
      let n = 0;
      for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) {
        sum += byDay.get(iso(d)) ?? 0;
        n++;
      }
      const yearChanged = first.getMonth() === 0 || i === 11;
      out.push({
        key: iso(first),
        label: yearChanged ? `${MONTHS[first.getMonth()]}/${String(first.getFullYear()).slice(2)}` : MONTHS[first.getMonth()]!,
        tick: (11 - i) % step === 0,
        value: n ? Math.round(sum / n) : 0,
      });
    }
  }
  return out;
}

/** Chooses how many monthly bars fit between readable labels at the current width. */
export function waterMonthTickStep(chartWidth: number) {
  if (chartWidth < 440) return 2;
  if (chartWidth < 650) return 2;
  return 1;
}

const WATER_CHART_Y_STEP_ML = 1000;
const WATER_CHART_Y_DEFAULT_MAX_ML = 5000;

/** Y-axis top for the water history chart (at least 5 L, extended in 1 L steps when needed). */
export function waterChartYMaxMl(peakMl: number) {
  const roundedPeak = Math.ceil(Math.max(0, peakMl) / WATER_CHART_Y_STEP_ML) * WATER_CHART_Y_STEP_ML;
  return Math.max(WATER_CHART_Y_DEFAULT_MAX_ML, roundedPeak);
}

export function waterChartYTicks(maxMl: number) {
  const top = waterChartYMaxMl(maxMl);
  const ticks: number[] = [];
  for (let ml = 0; ml <= top; ml += WATER_CHART_Y_STEP_ML) ticks.push(ml);
  return ticks;
}

/** Axis labels like "1.000 ml" on one line (pt-BR thousands). */
export function formatWaterChartYTick(ml: number) {
  return `${ml.toLocaleString("pt-BR")}\u00a0ml`;
}
