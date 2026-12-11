import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  aggregateDiaryProgress,
  type DiaryProgressGranularity,
  type DiaryProgressInput,
} from "@/lib/diary-progress-charts";
import { cn } from "@/lib/utils";

const GRANULARITIES = [
  { key: "dia", label: "Dia" },
  { key: "semana", label: "Semana" },
  { key: "mes", label: "Mês" },
] as const;

const pillIdle =
  "border border-[#4e5e59] bg-[#fdfbf8] text-[#1D473B] dark:border-[#51322c] dark:bg-[#2b2b2b] dark:text-[#F5F1E8]";
const pillActive = "border border-transparent bg-[#1D473B] text-[#F5F1E8] dark:bg-[#F25830] dark:text-[#191919]";

const chartShell =
  "rounded-xl border border-[#4e5e59] bg-[#fdfbf8] p-4 dark:border-[#51322c] dark:bg-[#2b2b2b] [--dp-axis:#191919] [--dp-tick:#1D473B] [--dp-grid:rgba(78,94,89,0.6)] [--dp-bar:#1D473B] [--dp-goal:#F25830] [--dp-legend:#1D473B] dark:[--dp-axis:#1D473B] dark:[--dp-tick:#F25830] dark:[--dp-grid:rgba(81,50,44,0.6)] dark:[--dp-bar:#F25830] dark:[--dp-goal:#F5F1E8] dark:[--dp-legend:#F25830]";

const tickStyle = { fill: "var(--dp-tick)", fontSize: 14, fontFamily: "Work Sans, sans-serif" };
const tooltipStyle = {
  contentStyle: { background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)" },
  labelStyle: { color: "var(--popover-foreground)" },
};

function DiaryProgressLegend({ seriesLabel, showMeta }: { seriesLabel: string; showMeta: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[var(--dp-bar)]" aria-hidden />
        <span className="font-sans text-sm font-normal text-[var(--dp-legend)]">{seriesLabel}</span>
      </div>
      {showMeta && (
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-6 shrink-0 items-center" aria-hidden>
            <span className="h-0.5 w-full rounded-full bg-[var(--dp-goal)]" />
            <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--dp-goal)]" />
          </span>
          <span className="font-sans text-sm font-normal text-[var(--dp-goal)]">Meta planejada</span>
        </div>
      )}
    </div>
  );
}

export function DiaryBalanceProgressChart({
  title,
  seriesLabel,
  points,
  mode = "avg",
  emptyMessage = "Sem registros no período.",
  className,
}: {
  title: string;
  seriesLabel: string;
  points: DiaryProgressInput[];
  mode?: "sum" | "avg";
  emptyMessage?: string;
  className?: string;
}) {
  const [granularity, setGranularity] = useState<DiaryProgressGranularity>("dia");
  const rows = useMemo(() => aggregateDiaryProgress(points, granularity, mode), [points, granularity, mode]);
  const showMeta = rows.some((r) => r.meta != null);
  const barSize = granularity === "dia" ? 4 : granularity === "semana" ? 10 : 14;
  const xTicks = useMemo(() => rows.filter((r) => r.tickLabel).map((r) => r.key), [rows]);
  const tickLabelByKey = useMemo(() => new Map(rows.map((r) => [r.key, r.tickLabel])), [rows]);

  return (
    <section className={cn(chartShell, "space-y-3", className)}>
      <h3 className="font-display text-base font-medium text-[#191919] dark:text-[#F5F1E8]">{title}</h3>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Período do gráfico">
        {GRANULARITIES.map((g) => (
          <button
            key={g.key}
            type="button"
            onClick={() => setGranularity(g.key)}
            className={cn(
              "h-9 rounded-full px-4 font-sans text-sm font-normal transition-colors",
              granularity === g.key ? pillActive : pillIdle,
            )}
          >
            {g.label}
          </button>
        ))}
      </div>
      {!rows.length ? (
        <p className="font-sans text-sm text-[#4e5e59] dark:text-[#965d52]">{emptyMessage}</p>
      ) : (
        <>
          <div className="h-56 sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} barCategoryGap={granularity === "dia" ? "18%" : "12%"}>
                <CartesianGrid stroke="var(--dp-grid)" strokeLinecap="round" vertical horizontal />
                <XAxis
                  dataKey="key"
                  tick={tickStyle}
                  stroke="var(--dp-axis)"
                  tickLine={{ stroke: "var(--dp-axis)" }}
                  ticks={xTicks.length ? xTicks : undefined}
                  interval={0}
                  minTickGap={16}
                  tickFormatter={(key) => tickLabelByKey.get(String(key)) ?? ""}
                />
                <YAxis tick={tickStyle} stroke="var(--dp-axis)" tickLine={{ stroke: "var(--dp-axis)" }} width={44} />
                <Tooltip {...tooltipStyle} />
                <Bar
                  dataKey="value"
                  name={seriesLabel}
                  fill="var(--dp-bar)"
                  radius={[4, 4, 0, 0]}
                  barSize={barSize}
                />
                {showMeta && (
                  <Line
                    type="monotone"
                    dataKey="meta"
                    name="Meta planejada"
                    stroke="var(--dp-goal)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    strokeLinecap="round"
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <DiaryProgressLegend seriesLabel={seriesLabel} showMeta={showMeta} />
        </>
      )}
    </section>
  );
}