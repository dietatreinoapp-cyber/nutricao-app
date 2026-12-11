import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bar, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { buildWaterBars, formatWaterChartYTick, waterChartYMaxMl, waterChartYTicks, waterMonthTickStep, type WaterHistoryMode } from "@/lib/water-history";

const db = supabase as any;
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function WaterHistoryChart({ patientId, goal, footerAction }: { patientId: string; goal: number; footerAction?: ReactNode }) {
  const [mode, setMode] = useState<WaterHistoryMode>("dia");
  const chartRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(360);
  const { data = [] } = useQuery({
    queryKey: ["water-history", patientId],
    queryFn: async () => {
      const from = new Date();
      from.setMonth(from.getMonth() - 12);
      from.setDate(1);
      const { data, error } = await db.from("daily_journal").select("log_date, water_ml").eq("patient_id", patientId).gte("log_date", iso(from));
      if (error) throw error;
      return (data ?? []) as { log_date: string; water_ml: number }[];
    },
  });

  useEffect(() => {
    const element = chartRef.current;
    if (!element) return;
    const update = () => setChartWidth(element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const monthStep = waterMonthTickStep(chartWidth);
  const bars = buildWaterBars(data, mode, new Date(), monthStep);
  const ticks = bars.filter((b) => b.tick).map((b) => b.key);
  const labelOf = new Map(bars.map((b) => [b.key, b.label]));
  const peakMl = Math.max(goal, ...bars.map((b) => b.value));
  const yMax = waterChartYMaxMl(peakMl);
  const yTicks = waterChartYTicks(peakMl);
  const axisText = { fill: "var(--wc-text)", fontSize: 12, fontFamily: "Work Sans, sans-serif" };

  return (
    <section className="mt-6 rounded-3xl border border-[#4e5e59] bg-[#fdfbf8] p-5 [--wc-axis:#191919] [--wc-bar:#1D473B] [--wc-goal:#F25830] [--wc-grid:rgba(78,94,89,0.14)] [--wc-text:#1D473B] dark:border-[#51322c] dark:bg-[#2b2b2b] dark:[--wc-axis:#1D473B] dark:[--wc-bar:#F25830] dark:[--wc-goal:#F25830] dark:[--wc-grid:rgba(245,241,232,0.08)] dark:[--wc-text:#F25830]">
      <h2 className="font-display text-xl font-medium text-[#191919] dark:text-[#F5F1E8]">Histórico de ingestão de água</h2>
      <div className="mt-4 flex gap-3">
        {([["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setMode(k)}
            className={"rounded-full border px-4 py-1 font-sans text-sm " + (mode === k
              ? "border-[#1D473B] bg-[#1D473B] text-[#F5F1E8] dark:border-[#F25830] dark:bg-[#F25830] dark:text-[#191919]"
              : "border-[#4e5e59] bg-[#fdfbf8] text-[#191919] dark:border-[#51322c] dark:bg-[#2b2b2b] dark:text-[#F5F1E8]")}>{l}</button>
        ))}
      </div>
      <div ref={chartRef} className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={bars} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} barCategoryGap="12%" barGap={2}>
            <CartesianGrid stroke="var(--wc-grid)" strokeLinecap="round" vertical horizontal />
            <XAxis dataKey="key" ticks={ticks} interval={0} tickFormatter={(k) => labelOf.get(k) ?? ""} tick={axisText} stroke="var(--wc-axis)" tickLine={{ stroke: "var(--wc-axis)" }} />
            <YAxis domain={[0, yMax]} ticks={yTicks} allowDecimals={false} tickFormatter={formatWaterChartYTick} tick={{ ...axisText, style: { whiteSpace: "nowrap" } }} stroke="var(--wc-axis)" width={76} />
            <Bar dataKey="value" fill="var(--wc-bar)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            {goal > 0 && (
              <ReferenceLine
                y={goal}
                stroke="var(--wc-goal)"
                strokeWidth={1.5}
                strokeDasharray="6 5"
                strokeLinecap="round"
                ifOverflow="extendDomain"
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-6 font-sans text-sm">
        <span className="flex items-center gap-2 text-[#1D473B] dark:text-[#F25830]"><span className="h-4 w-4 rounded-md bg-[#1D473B] dark:bg-[#F25830]" />Consumido (ml)</span>
        <span className="flex items-center gap-2 text-[#F25830]">
          <svg width="26" height="10" viewBox="0 0 26 10" aria-hidden><line x1="1" y1="5" x2="25" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="5 4" /></svg>
          Meta planejada
        </span>
        {footerAction && <span className="ml-auto flex justify-end">{footerAction}</span>}
      </div>
    </section>
  );
}
