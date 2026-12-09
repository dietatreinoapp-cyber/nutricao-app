import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { waterGoalMl } from "@/lib/diary";
import { dietStatus } from "@/lib/diet-validity";
import { checkinEstimates } from "@/lib/monitoring";
import { Info } from "lucide-react";
import { WeightChart } from "@/components/WeightTracking";
import { cn } from "@/lib/utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
export const PROGRESS_PERIODS = [
  { key: 7, label: "7 dias" },
  { key: 30, label: "30 dias" },
  { key: 90, label: "90 dias" },
  { key: 0, label: "Todo o período" },
] as const;
const DIARY_DIET_CHART_VIEWS = [
  { key: "all", label: "Todos" },
  { key: "kcal", label: "Ingestão" },
  { key: "macros", label: "Macros" },
  { key: "treino", label: "Treino" },
] as const;
type DiaryDietChartView = (typeof DIARY_DIET_CHART_VIEWS)[number]["key"];
const MACROS = [
  { key: "carbs", label: "Carboidratos" },
  { key: "protein", label: "Proteínas" },
  { key: "fat", label: "Gorduras" },
  { key: "water", label: "Água" },
] as const;
export type ProgressMacroKey = (typeof MACROS)[number]["key"];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const short = (s: string) => s.slice(8, 10) + "/" + s.slice(5, 7);

export type ProgressHistoryRow = {
  date: string;
  label: string;
  kcal?: number;
  kcalEst?: number;
  carbs: number;
  protein: number;
  fat: number;
  water: number;
  waterGoal: number;
  burned: number;
  meta?: number;
  carbsMeta?: number;
  proteinMeta?: number;
  fatMeta?: number;
};

type P = { id: string; weight_kg: number | null };

const diaryPillActive = "bg-[#1D473B] text-[#F5F1E8] dark:bg-[#F25830] dark:text-[#191919]";
const diaryPillIdle =
  "border border-[#4e5e59] bg-[#fdfbf8] text-[#1D473B] dark:border-[#51322c] dark:bg-[#2b2b2b] dark:text-[#F5F1E8]";
const diaryMuted = "text-[#4e5e59] dark:text-[#965d52]";

export function useProgressHistoryData(patientId: string, days: number) {
  return useQuery({
    queryKey: ["progress-history", patientId, days],
    queryFn: async () => {
      const from = days ? iso(new Date(Date.now() - (days - 1) * 86400000)) : "1900-01-01";
      const [m, j, w, p, d, ck] = await Promise.all([
        db.from("daily_meal_logs").select("log_date, kcal, carbs, protein, fat").eq("patient_id", patientId).gte("log_date", from),
        db.from("daily_journal").select("log_date, water_ml, water_goal_ml").eq("patient_id", patientId).gte("log_date", from),
        db.from("workout_logs").select("log_date, kcal").eq("patient_id", patientId).gte("log_date", from),
        db.from("patients").select("daily_water_goal_ml").eq("id", patientId).maybeSingle(),
        db.from("diets").select("target_kcal, target_carbs, target_protein, target_fat, is_active, start_date, end_date").eq("patient_id", patientId),
        db.from("weekly_checkins").select("week_date, diet_mode, estimated_daily_kcal").eq("patient_id", patientId).eq("diet_mode", "estimativa"),
      ]);
      const active = ((d.data ?? []) as {
        target_kcal: number | null;
        target_carbs: number | null;
        target_protein: number | null;
        target_fat: number | null;
        is_active: boolean;
        start_date: string | null;
        end_date: string | null;
      }[]).find((x) => dietStatus(x) === "ativo");
      const meta = active?.target_kcal ?? null;
      const mm = (v: number | null | undefined) => (v ? Math.round(Number(v)) : undefined);
      const map = new Map<string, { date: string; kcal: number; carbs: number; protein: number; fat: number; water: number; waterGoal: number; burned: number; estimated?: boolean }>();
      const get = (date: string) => {
        if (!map.has(date)) map.set(date, { date, kcal: 0, carbs: 0, protein: 0, fat: 0, water: 0, waterGoal: waterGoalMl(p.data?.daily_water_goal_ml), burned: 0 });
        return map.get(date)!;
      };
      for (const r of m.data ?? []) {
        const x = get(r.log_date);
        x.kcal += Number(r.kcal);
        x.carbs += Number(r.carbs ?? 0);
        x.protein += Number(r.protein ?? 0);
        x.fat += Number(r.fat ?? 0);
      }
      for (const r of j.data ?? []) {
        const x = get(r.log_date);
        x.water = r.water_ml;
        x.waterGoal = waterGoalMl(p.data?.daily_water_goal_ml, r.water_goal_ml);
      }
      for (const r of w.data ?? []) get(r.log_date).burned += Number(r.kcal);
      const est = checkinEstimates(ck.data ?? []);
      for (const [date, kcal] of est.days) {
        if (date >= from && date <= iso(new Date())) {
          const x = get(date);
          x.kcal = kcal;
          x.estimated = true;
        }
      }
      const ranges = est.ranges.filter((r) => r.to >= from);
      const rows: ProgressHistoryRow[] = [...map.values()]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((r) => ({
          ...r,
          label: short(r.date),
          kcal: r.estimated ? undefined : Math.round(r.kcal),
          kcalEst: r.estimated ? Math.round(r.kcal) : undefined,
          burned: Math.round(r.burned),
          meta: meta ? Math.round(Number(meta)) : undefined,
          carbs: Math.round(r.carbs),
          protein: Math.round(r.protein),
          fat: Math.round(r.fat),
          carbsMeta: mm(active?.target_carbs),
          proteinMeta: mm(active?.target_protein),
          fatMeta: mm(active?.target_fat),
        }));
      return { rows, ranges };
    },
  });
}

function EmptyNote({ diary }: { diary?: boolean }) {
  return <p className={cn("font-sans text-sm", diary ? diaryMuted : "text-muted-foreground")}>Sem registros no período.</p>;
}

function ProgressChartCard({
  title,
  children,
  action,
  note,
  variant = "profile",
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  note?: ReactNode;
  variant?: "profile" | "diary";
}) {
  return (
    <section
      className={cn(
        "space-y-2",
        variant === "diary"
          ? "rounded-xl border border-[#4e5e59] bg-[#fdfbf8] p-3 dark:border-[#51322c] dark:bg-[#2b2b2b]"
          : "rounded-lg border p-4",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          className={cn(
            "font-display",
            variant === "diary" ? "text-sm font-medium text-[#1D473B] dark:text-[#F25830]" : "font-semibold",
          )}
        >
          {title}
        </h3>
        {action}
      </div>
      {note}
      <div className={variant === "diary" ? "h-52" : "h-56"}>{children}</div>
    </section>
  );
}

const grid = <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />;
const tooltipProps = {
  contentStyle: { background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)" },
  labelStyle: { color: "var(--popover-foreground)" },
};

export function ProgressPeriodPills({
  days,
  onChange,
  variant = "profile",
}: {
  days: number;
  onChange: (days: number) => void;
  variant?: "profile" | "diary";
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {PROGRESS_PERIODS.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => onChange(p.key)}
          className={cn(
            "rounded-full font-sans text-sm font-normal transition-colors",
            variant === "diary"
              ? cn("h-9 px-3", days === p.key ? diaryPillActive : diaryPillIdle)
              : cn("border px-3 py-1", days === p.key ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"),
          )}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}

function DiaryDietChartViewPills({ view, onChange }: { view: DiaryDietChartView; onChange: (view: DiaryDietChartView) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Gráficos de dieta">
      {DIARY_DIET_CHART_VIEWS.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => onChange(p.key)}
          className={cn(
            "h-9 rounded-full px-3 font-sans text-sm font-normal transition-colors",
            view === p.key ? diaryPillActive : diaryPillIdle,
          )}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}

export function KcalIntakeChart({
  rows,
  ranges,
  variant = "profile",
}: {
  rows: ProgressHistoryRow[];
  ranges: { from: string; to: string; kcal: number }[];
  variant?: "profile" | "diary";
}) {
  const note =
    ranges.length > 0 ? (
      <ul className="space-y-1">
        {ranges.map((r) => (
          <li
            key={r.from}
            className="flex items-start gap-1.5 rounded-md border border-dashed border-accent bg-accent/10 px-2 py-1 text-xs"
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
            Do dia {short(r.from)} ao dia {short(r.to)}, as calorias são uma estimativa com base no registro simplificado do check-in
            semanal (~{r.kcal.toLocaleString("pt-BR")} kcal/dia).
          </li>
        ))}
      </ul>
    ) : undefined;
  return (
    <ProgressChartCard title="Ingestão calórica (kcal)" note={note} variant={variant}>
      {rows.some((r) => r.kcal || r.kcalEst) ? (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows}>
            {grid}
            <XAxis dataKey="label" fontSize={11} />
            <YAxis fontSize={11} width={40} />
            <Tooltip {...tooltipProps} />
            <Legend />
            <Bar dataKey="kcal" name="Consumidas" stackId="k" fill="var(--accent)" />
            {ranges.length > 0 && (
              <Bar
                dataKey="kcalEst"
                name="Estimativa (registro simplificado)"
                stackId="k"
                fill="var(--accent)"
                fillOpacity={0.4}
                stroke="var(--accent)"
                strokeDasharray="4 3"
              />
            )}
            <Line dataKey="meta" name="Meta planejada" stroke="var(--chart-2)" strokeWidth={2} strokeDasharray="5 5" dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      ) : (
        <EmptyNote diary={variant === "diary"} />
      )}
    </ProgressChartCard>
  );
}

export function MacroEvolutionChart({
  rows,
  macro,
  onMacroChange,
  variant = "profile",
}: {
  rows: ProgressHistoryRow[];
  macro: ProgressMacroKey;
  onMacroChange?: (macro: ProgressMacroKey) => void;
  variant?: "profile" | "diary";
}) {
  const macroLabel = MACROS.find((x) => x.key === macro)!.label.toLowerCase();
  const title =
    macro === "water" ? "Evolução do consumo de água (ml/dia)" : `Evolução de ${macroLabel} (g/dia)`;
  const action =
    onMacroChange &&
    (variant === "profile" ? (
      <div className="flex gap-1">
        {MACROS.map((x) => (
          <button
            key={x.key}
            type="button"
            onClick={() => onMacroChange(x.key)}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${macro === x.key ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}
          >
            {x.label}
          </button>
        ))}
      </div>
    ) : variant === "diary" ? (
      <div className="flex flex-wrap gap-1.5">
        {MACROS.map((x) => (
          <button
            key={x.key}
            type="button"
            onClick={() => onMacroChange(x.key)}
            className={cn(
              "h-8 rounded-full px-2.5 font-sans text-xs font-normal transition-colors",
              macro === x.key ? diaryPillActive : diaryPillIdle,
            )}
          >
            {x.label}
          </button>
        ))}
      </div>
    ) : null);
  const metaKey = macro === "water" ? "waterGoal" : (`${macro}Meta` as const);
  return (
    <ProgressChartCard title={title} action={action} variant={variant}>
      {rows.some((r) => r[macro]) ? (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows}>
            {grid}
            <XAxis dataKey="label" fontSize={11} />
            <YAxis fontSize={11} width={macro === "water" ? 48 : 40} />
            <Tooltip {...tooltipProps} />
            <Legend />
            <Bar dataKey={macro} name={macro === "water" ? "Consumido (ml)" : "Consumido"} fill="var(--accent)" />
            <Line dataKey={metaKey} name="Meta planejada" stroke="var(--chart-2)" strokeWidth={2} strokeDasharray="5 5" dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      ) : (
        <EmptyNote diary={variant === "diary"} />
      )}
    </ProgressChartCard>
  );
}

export function WorkoutBurnChart({ rows, variant = "profile" }: { rows: ProgressHistoryRow[]; variant?: "profile" | "diary" }) {
  return (
    <ProgressChartCard title="Gasto calórico nos treinos (kcal)" variant={variant}>
      {rows.some((r) => r.burned) ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows}>
            {grid}
            <XAxis dataKey="label" fontSize={11} />
            <YAxis fontSize={11} width={40} />
            <Tooltip {...tooltipProps} />
            <Bar dataKey="burned" name="Gasto ativo" fill="var(--accent)" />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <EmptyNote diary={variant === "diary"} />
      )}
    </ProgressChartCard>
  );
}

/** Gráficos de dieta na aba Progressão do Diário (antes no Perfil). */
export function DiaryDietProgressCharts({ patientId }: { patientId: string }) {
  const [days, setDays] = useState(30);
  const [chartView, setChartView] = useState<DiaryDietChartView>("all");
  const [macro, setMacro] = useState<ProgressMacroKey>("carbs");
  const { data, isLoading } = useProgressHistoryData(patientId, days);
  const rows = data?.rows ?? [];
  const ranges = data?.ranges ?? [];
  if (isLoading) {
    return <div className="min-h-[8rem] animate-pulse rounded-lg bg-muted/30" aria-busy="true" aria-label="Carregando gráficos" />;
  }
  const showKcal = chartView === "all" || chartView === "kcal";
  const showMacros = chartView === "all" || chartView === "macros";
  const showTreino = chartView === "all" || chartView === "treino";
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <ProgressPeriodPills days={days} onChange={setDays} variant="diary" />
        <DiaryDietChartViewPills view={chartView} onChange={setChartView} />
      </div>
      {showKcal && <KcalIntakeChart rows={rows} ranges={ranges} variant="diary" />}
      {showMacros && <MacroEvolutionChart rows={rows} macro={macro} onMacroChange={setMacro} variant="diary" />}
      {showTreino && <WorkoutBurnChart rows={rows} variant="diary" />}
    </div>
  );
}

export function ProgressHistory({ patient }: { patient: P }) {
  const [days, setDays] = useState<number>(30);
  const [macro, setMacro] = useState<ProgressMacroKey>("carbs");
  const { data } = useProgressHistoryData(patient.id, days);
  const rows = data?.rows ?? [];
  return (
    <div className="space-y-6">
      <ProgressPeriodPills days={days} onChange={setDays} />
      <MacroEvolutionChart rows={rows} macro={macro} onMacroChange={setMacro} />
      <WeightChart patient={patient} />
    </div>
  );
}