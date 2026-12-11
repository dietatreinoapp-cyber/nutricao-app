import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Scale, Target } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { DiaryProgressInput } from "@/lib/diary-progress-charts";
import { DiaryBalanceProgressChart } from "@/components/DiaryProgressCharts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const today = () => new Date().toISOString().slice(0, 10);
const br = (d: string) => d.split("-").reverse().join("/");

type P = { id: string; weight_kg: number | null };
type Goal = { weight_goal_weekly_kg: number | null; weight_goal_start_kg: number | null; weight_goal_start_date: string | null; weight_goal_end_date: string | null; weight_goal_target_kg: number | null };
type Log = { id: string; logged_on: string; weight_kg: number; created_by?: string | null; created_at?: string };
const EMPTY_GOAL: Goal = { weight_goal_weekly_kg: null, weight_goal_start_kg: null, weight_goal_start_date: null, weight_goal_end_date: null, weight_goal_target_kg: null };
const num = (v: string) => parseFloat(v.replace(",", "."));
const weeksBetween = (a: string, b: string) => (new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / (7 * 86400000);
const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function useGoal(id: string) {
  return useQuery({
    queryKey: ["weight-goal", id],
    queryFn: async (): Promise<Goal> => {
      const { data, error } = await db.from("patients").select("weight_goal_weekly_kg, weight_goal_start_kg, weight_goal_start_date, weight_goal_end_date, weight_goal_target_kg").eq("id", id).maybeSingle();
      if (error) throw error;
      return data ?? EMPTY_GOAL;
    },
  });
}

export function WeightGoal({
  patient,
  canEdit,
  diary,
  afterWeightCard,
}: {
  patient: P;
  canEdit: boolean;
  diary?: boolean;
  afterWeightCard?: boolean;
}) {
  const qc = useQueryClient();
  const { data: goal } = useGoal(patient.id);
  const { data: logs = [] } = useLogs(patient.id, !!diary);
  const [form, setForm] = useState<{ weekly: string; start: string; date: string; end: string; target: string } | null>(null);
  const f = form ?? {
    weekly: goal?.weight_goal_weekly_kg?.toString() ?? "",
    start: (goal?.weight_goal_start_kg ?? patient.weight_kg)?.toString() ?? "",
    date: goal?.weight_goal_start_date ?? today(),
    end: goal?.weight_goal_end_date ?? "",
    target: goal?.weight_goal_target_kg?.toString() ?? "",
  };
  const set = (k: keyof typeof f, v: string) => setForm({ ...f, [k]: v });
  const formWeeks = f.date && f.end ? weeksBetween(f.date, f.end) : NaN;
  const suggestedTarget = !Number.isNaN(formWeeks) && !Number.isNaN(num(f.weekly)) && !Number.isNaN(num(f.start)) ? num(f.start) + num(f.weekly) * formWeeks : NaN;
  const save = async () => {
    const weekly = num(f.weekly);
    if (Number.isNaN(weekly)) { toast.error("Informe a meta semanal"); return; }
    if (!f.end) { toast.error("Informe a data final da meta"); return; }
    const startDate = f.date || today();
    if (f.end <= startDate) { toast.error("A data final deve ser depois do início"); return; }
    const start = num(f.start);
    const target = num(f.target);
    const { error } = await db.from("patients").update({
      weight_goal_weekly_kg: weekly,
      weight_goal_start_kg: Number.isNaN(start) ? null : start,
      weight_goal_start_date: startDate,
      weight_goal_end_date: f.end,
      weight_goal_target_kg: Number.isNaN(target) ? (Number.isNaN(suggestedTarget) ? null : Math.round(suggestedTarget * 10) / 10) : target,
    }).eq("id", patient.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Meta salva");
    setForm(null);
    qc.invalidateQueries({ queryKey: ["weight-goal", patient.id] });
  };
  const w = goal?.weight_goal_weekly_kg;
  const s = goal?.weight_goal_start_date;
  const e = goal?.weight_goal_end_date;
  const totalWeeks = s && e ? weeksBetween(s, e) : null;
  const elapsed = s && totalWeeks ? Math.min(Math.max(weeksBetween(s, today()) / totalWeeks, 0), 1) : null;
  const remainingDays = e ? Math.ceil(weeksBetween(today(), e) * 7) : null;
  const targetKg = goal?.weight_goal_target_kg != null ? Number(goal.weight_goal_target_kg) : null;
  if (diary) {
    const latest = logs.length ? logs[logs.length - 1]! : null;
    const currentKg = latest ? Number(latest.weight_kg) : patient.weight_kg;
    const metaBlock =
      targetKg != null ? (
        <div className={afterWeightCard ? "min-w-0" : "shrink-0 text-right"}>
          <p className={cn("font-sans text-sm font-normal tabular-nums text-[#4e5e59] dark:text-[#965d52] sm:text-base", afterWeightCard && "text-left")}>
            Meta: <span className="font-semibold text-ink dark:text-[#F5F1E8]">{fmt(targetKg)} kg</span>
          </p>
          {elapsed != null && (
            <div
              className={cn(
                "mt-1.5 overflow-hidden rounded-full bg-[#e6e3d6] dark:bg-[#3a3a3a]",
                afterWeightCard ? "h-2 w-full max-w-none" : "ml-auto h-2 w-[6.5rem]",
              )}
            >
              <div className="h-full rounded-full bg-[#1D473B] dark:bg-[#337d68]" style={{ width: `${elapsed * 100}%` }} />
            </div>
          )}
          {remainingDays != null && (
            <p className="mt-1 font-sans text-xs font-normal leading-tight text-[#4e5e59] sm:text-sm dark:text-[#965d52]">
              {remainingDays > 0 ? `Faltam ${remainingDays} dias` : "Período encerrado"}
            </p>
          )}
        </div>
      ) : null;
    if (afterWeightCard) {
      if (!metaBlock) return null;
      return (
        <section
          className="min-w-0 rounded-3xl border border-[#4e5e59] bg-[#fdfbf8] p-5 dark:border-[#51322c] dark:bg-[#2b2b2b] sm:p-6"
          data-tour="peso-goal-card"
        >
          {metaBlock}
        </section>
      );
    }
    return (
      <section
        className="min-w-0 rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] p-4 dark:border-[#51322c] dark:bg-[#2b2b2b]"
        data-tour="peso-goal-card"
      >
        <div className="flex min-w-0 items-start justify-between gap-3">
          <p className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-display text-sm font-normal text-ink dark:text-[#F5F1E8]">Peso</span>
            {currentKg != null && currentKg > 0 ? (
              <>
                <span className="font-display text-base font-medium tabular-nums text-ink dark:text-[#F5F1E8]">{fmt(currentKg)} kg</span>
                {latest && (
                  <span className="font-sans text-xs font-normal text-[#4e5e59] dark:text-[#965d52]">({br(latest.logged_on)})</span>
                )}
              </>
            ) : (
              <span className="font-display text-base font-medium tabular-nums text-ink dark:text-[#F5F1E8]">—</span>
            )}
          </p>
          {metaBlock}
        </div>
      </section>
    );
  }
  return (
    <section className="rounded-lg border p-4 space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Target className="h-5 w-5 text-primary" />Meta de peso</h2>
      {w != null ? (
        <div className="space-y-2">
          <p className="text-sm">
            <span className="font-semibold">{w > 0 ? "Ganho" : w < 0 ? "Perda" : "Manutenção"} de {Math.abs(w).toLocaleString("pt-BR")} kg por semana</span>
            {goal?.weight_goal_start_kg != null && <> · peso inicial {fmt(Number(goal.weight_goal_start_kg))} kg</>}
            {goal?.weight_goal_target_kg != null && <> · meta final {fmt(Number(goal.weight_goal_target_kg))} kg</>}
          </p>
          {s && (
            <div className="rounded-md bg-muted/50 p-3 space-y-2">
              <p className="text-sm"><span className="text-muted-foreground">Período:</span> <span className="font-semibold">{br(s)}{e ? ` até ${br(e)}` : " (sem data final)"}</span>
                {totalWeeks != null && <span className="text-muted-foreground"> · {Math.round(totalWeeks)} semanas</span>}
              </p>
              {elapsed != null && (
                <>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-background"><div className="h-full bg-primary" style={{ width: `${elapsed * 100}%` }} /></div>
                  <p className="text-xs text-muted-foreground">{remainingDays != null && remainingDays > 0 ? `Faltam ${remainingDays} dias` : remainingDays != null && remainingDays <= 0 ? "Período encerrado" : ""}</p>
                </>
              )}
            </div>
          )}
        </div>
      ) : <p className="text-sm text-muted-foreground">Nenhuma meta definida.</p>}
      {canEdit && (
        <div className="space-y-2">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 items-end">
            <div><Label>Meta semanal (kg)</Label><Input value={f.weekly} onChange={(ev) => set("weekly", ev.target.value)} placeholder="-0,5 / 0,3" /></div>
            <div><Label>Peso inicial (kg)</Label><Input value={f.start} onChange={(ev) => set("start", ev.target.value)} inputMode="decimal" /></div>
            <div><Label>Meta final (kg)</Label><Input value={f.target} onChange={(ev) => set("target", ev.target.value)} inputMode="decimal" placeholder={Number.isNaN(suggestedTarget) ? "" : fmt(suggestedTarget)} /></div>
            <div><Label>Início</Label><Input type="date" value={f.date} onChange={(ev) => set("date", ev.target.value)} /></div>
            <div><Label>Data final</Label><Input type="date" value={f.end} min={f.date} onChange={(ev) => set("end", ev.target.value)} /></div>
            <Button onClick={save}>Salvar meta</Button>
          </div>
          {!Number.isNaN(formWeeks) && formWeeks > 0 && (
            <p className="text-xs text-muted-foreground">{Math.round(formWeeks)} semanas{!Number.isNaN(suggestedTarget) && <> · peso esperado ao final: {fmt(suggestedTarget)} kg</>}</p>
          )}
        </div>
      )}
    </section>
  );
}

function useLogs(id: string, enabled = true) {
  return useQuery({
    enabled: enabled && !!id,
    queryKey: ["weight-logs", id],
    queryFn: async (): Promise<Log[]> => {
      const { data, error } = await db
        .from("weight_logs")
        .select("id, logged_on, weight_kg, created_by, created_at")
        .eq("patient_id", id)
        .order("logged_on", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Log[];
    },
  });
}

function validWeightLogs(logs: Log[]): Log[] {
  return logs.filter((l) => Number(l.weight_kg) > 0);
}

export function WeightEntry({ patient, date: dateProp, trainer = false }: { patient: P; date?: string; trainer?: boolean }) {
  const qc = useQueryClient();
  const { data: logs = [] } = useLogs(patient.id);
  const [date, setDate] = useState(dateProp ?? today());
  useEffect(() => { if (dateProp) setDate(dateProp); }, [dateProp]);
  const [weight, setWeight] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["weight-logs", patient.id] });
  const add = async () => {
    const v = parseFloat(weight.replace(",", "."));
    if (!v) { toast.error("Informe o peso"); return; }
    const existed = logs.some((l) => l.logged_on === date);
    const { error } = await db.from("weight_logs").upsert({ patient_id: patient.id, logged_on: date, weight_kg: v }, { onConflict: "patient_id,logged_on" });
    if (error) { toast.error(error.message); return; }
    // Keep patient record in sync when this is the most recent weighing
    const newest = logs.every((l) => l.logged_on <= date);
    if (newest) await db.from("patients").update({ weight_kg: v }).eq("id", patient.id);
    setWeight("");
    toast.success(existed ? "Peso do dia atualizado" : "Peso registrado");
    refresh();
    qc.invalidateQueries({ queryKey: ["patients"] });
    qc.invalidateQueries({ queryKey: ["patient"] });
  };
  const latest = [...logs].filter((l) => l.logged_on <= date).pop();
  if (trainer) {
    const last = logs[logs.length - 1];
    return (
      <section className="rounded-lg border p-4 space-y-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Scale className="h-5 w-5 text-primary" />Atualizar peso do paciente</h2>
        <p className="text-sm text-muted-foreground">Último registro: {last ? `${Number(last.weight_kg).toLocaleString("pt-BR")} kg em ${br(last.logged_on)}` : "nenhum"}</p>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <div><Label>Data da pesagem</Label><Input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></div>
          <div><Label>Novo peso (kg)</Label><Input className="w-28" value={weight} onChange={(e) => setWeight(e.target.value)} inputMode="decimal" placeholder="kg" /></div>
          <Button type="submit">Registrar peso</Button>
        </form>
      </section>
    );
  }
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
      <div className="flex items-center gap-2">
        <Scale className="h-5 w-5 text-primary" />
        <span className="text-sm font-semibold">Peso</span>
        <span className="font-display text-xl font-bold">{latest ? `${Number(latest.weight_kg).toLocaleString("pt-BR")} kg` : "—"}</span>
        {latest && latest.logged_on !== date && <span className="text-xs text-muted-foreground">({br(latest.logged_on)})</span>}
      </div>
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input className="h-9 w-20" aria-label="Peso (kg)" placeholder="kg" value={weight} onChange={(e) => setWeight(e.target.value)} inputMode="decimal" />
        <Button size="sm" type="submit">Salvar</Button>
      </form>
    </section>
  );
}

function buildWeightProgressInputs(logs: Log[], goal: Goal | undefined): DiaryProgressInput[] {
  const valid = validWeightLogs(logs);
  const weekly = goal?.weight_goal_weekly_kg;
  const baseDate = goal?.weight_goal_start_date ?? valid[0]?.logged_on;
  const baseKg = goal?.weight_goal_start_kg ?? valid[0]?.weight_kg;
  const metas = new Map<string, number>();
  if (weekly != null && baseDate && baseKg != null) {
    const start = new Date(`${baseDate}T12:00:00`).getTime();
    for (const l of valid) {
      const days = (new Date(`${l.logged_on}T12:00:00`).getTime() - start) / 86400000;
      metas.set(l.logged_on, Math.round((Number(baseKg) + Number(weekly) * (days / 7)) * 10) / 10);
    }
  }
  return valid.map((l) => ({
    date: l.logged_on,
    value: Number(l.weight_kg),
    meta: metas.get(l.logged_on) ?? null,
  }));
}

const diaryWeightChartVars =
  "[--wc-axis:#191919] [--wc-bar:#1D473B] [--wc-goal:#F25830] [--wc-grid:rgba(78,94,89,0.28)] [--wc-text:#1D473B] dark:[--wc-axis:#1D473B] dark:[--wc-bar:#F25830] dark:[--wc-goal:#F5F1E8] dark:[--wc-grid:rgba(81,50,44,0.32)] dark:[--wc-text:#F25830]";

type WeightChartRow = { data: string; Peso?: number; Meta?: number; latestPeso?: boolean };

const KG_STEP = 2;

function weightChartNumbers(rows: WeightChartRow[]) {
  const nums: number[] = [];
  for (const row of rows) {
    if (row.Peso != null && Number.isFinite(row.Peso)) nums.push(row.Peso);
    if (row.Meta != null && Number.isFinite(row.Meta)) nums.push(row.Meta);
  }
  return nums;
}

function weightChartYDomain(nums: number[]) {
  if (!nums.length) return [0, 100] as [number, number];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const pad = KG_STEP;
  let lo = Math.floor((min - pad) / KG_STEP) * KG_STEP;
  let hi = Math.ceil((max + pad) / KG_STEP) * KG_STEP;
  if (hi - lo < KG_STEP * 3) hi = lo + KG_STEP * 3;
  return [lo, hi] as [number, number];
}

function weightChartYTicks([lo, hi]: [number, number]) {
  const out: number[] = [];
  for (let v = lo; v <= hi; v += KG_STEP) out.push(v);
  return out;
}

function weightChartXTicks(rows: WeightChartRow[], maxTicks = 5) {
  if (rows.length <= maxTicks) return rows.map((r) => r.data);
  const picks = new Set<number>();
  for (let i = 0; i < maxTicks; i += 1) {
    picks.add(Math.round((i * (rows.length - 1)) / (maxTicks - 1)));
  }
  return [...picks].sort((a, b) => a - b).map((i) => rows[i]!.data);
}

function DiaryWeightChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="max-w-[9rem] rounded-md border border-[#4e5e59]/50 bg-[#fdfbf8] px-2 py-1.5 font-sans text-[11px] leading-snug text-[#191919] shadow-sm dark:border-[#51322c] dark:bg-[#2b2b2b] dark:text-[#F5F1E8]">
      <p className="font-medium tabular-nums">{label}</p>
      {payload
        .filter((p) => p.value != null && Number.isFinite(Number(p.value)))
        .map((p) => (
          <p key={p.name} className="tabular-nums" style={{ color: p.color }}>
            {p.name}: {Number(p.value).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} kg
          </p>
        ))}
    </div>
  );
}

function diaryPesoDot(props: { cx?: number; cy?: number; payload?: WeightChartRow; value?: number }) {
  const { cx, cy, payload, value } = props;
  if (value == null || cx == null || cy == null) return null;
  const latest = payload?.latestPeso;
  if (latest) {
    return <circle cx={cx} cy={cy} r={5} fill="var(--wc-bar)" stroke="#fdfbf8" strokeWidth={2} />;
  }
  return <circle cx={cx} cy={cy} r={4} fill="#fdfbf8" stroke="var(--wc-bar)" strokeWidth={2} />;
}

function diaryMetaDot(props: { cx?: number; cy?: number; index?: number; value?: number; lastIndex: number }) {
  const { cx, cy, index, value, lastIndex } = props;
  if (value == null || cx == null || cy == null || index !== lastIndex) return null;
  return <circle cx={cx} cy={cy} r={4} fill="var(--wc-goal)" stroke="#fdfbf8" strokeWidth={1.5} />;
}

export function WeightChart({
  patient,
  diary,
  inSlide,
  diaryBalanceProgress,
  embedded,
}: {
  patient: P;
  diary?: boolean;
  inSlide?: boolean;
  diaryBalanceProgress?: boolean;
  /** Gráfico dentro do `DiaryWeightCard`, sem borda/card próprio. */
  embedded?: boolean;
}) {
  const { data: goal } = useGoal(patient.id);
  const { data: logs = [], isLoading: logsLoading, isError: logsError, error: logsErr } = useLogs(patient.id);
  const validLogs = validWeightLogs(logs);
  const chartLoading = (
    <div
      className={cn("min-h-32 animate-pulse rounded-lg bg-muted/30", diary ? "h-72 sm:h-80" : "h-64")}
      aria-busy="true"
      aria-label="Carregando progressão do peso"
    />
  );
  if (diary && diaryBalanceProgress) {
    if (logsLoading) return chartLoading;
    if (logsError) {
      return (
        <p className={cn("text-base text-destructive", inSlide ? "mt-0" : "mt-6")}>
          Não foi possível carregar os registros de peso{logsErr instanceof Error && logsErr.message ? `: ${logsErr.message}` : "."}
        </p>
      );
    }
    const points = buildWeightProgressInputs(logs, goal);
    return (
      <DiaryBalanceProgressChart
        title="Progressão do peso"
        seriesLabel="Peso (kg)"
        points={points}
        mode="avg"
        emptyMessage="Nenhum registro de peso ainda."
        className={cn(inSlide ? "mt-0" : "mt-6", "rounded-3xl p-6 sm:p-7")}
      />
    );
  }
  const weekly = goal?.weight_goal_weekly_kg;
  const baseDate = goal?.weight_goal_start_date ?? validLogs[0]?.logged_on;
  const baseKg = goal?.weight_goal_start_kg ?? validLogs[0]?.weight_kg;
  const latestPesoOn = validLogs[validLogs.length - 1]?.logged_on;
  const byDate = new Map<string, WeightChartRow>();
  for (const l of validLogs) {
    byDate.set(l.logged_on, {
      data: br(l.logged_on).slice(0, 5),
      Peso: Number(l.weight_kg),
      latestPeso: l.logged_on === latestPesoOn,
    });
  }
  if (weekly != null && baseDate && baseKg != null && validLogs.length > 0) {
    const start = new Date(`${baseDate}T12:00:00`).getTime();
    const lastLog = new Date(`${validLogs[validLogs.length - 1]!.logged_on}T12:00:00`).getTime();
    const goalEnd = goal?.weight_goal_end_date ? new Date(`${goal.weight_goal_end_date}T12:00:00`).getTime() : start + 12 * 7 * 86400000;
    const end = Math.max(lastLog, goalEnd);
    for (let t = start; t <= end; t += 7 * 86400000) {
      const isoD = new Date(t).toISOString().slice(0, 10);
      const meta = Math.round((Number(baseKg) + Number(weekly) * ((t - start) / (7 * 86400000))) * 10) / 10;
      const existing = byDate.get(isoD);
      if (existing) existing.Meta = meta;
      else byDate.set(isoD, { data: br(isoD).slice(0, 5), Meta: meta });
    }
    for (const l of validLogs) {
      const days = (new Date(`${l.logged_on}T12:00:00`).getTime() - start) / 86400000;
      byDate.get(l.logged_on)!.Meta = Math.round((Number(baseKg) + Number(weekly) * (days / 7)) * 10) / 10;
    }
  }
  const data = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v);
  const hasPeso = data.some((row) => row.Peso != null && Number.isFinite(row.Peso));
  const diaryScale =
    diary && hasPeso
      ? (() => {
          const domain = weightChartYDomain(weightChartNumbers(data));
          return { domain, yTicks: weightChartYTicks(domain), xTicks: weightChartXTicks(data) };
        })()
      : null;
  const axisText = diary
    ? { fill: "var(--wc-text)", fontSize: 14, fontFamily: "Work Sans, sans-serif" }
    : undefined;
  const title = (
    <h2
      className={cn(
        "flex items-center gap-2 font-display font-semibold",
        diary ? (embedded ? "text-xl font-medium text-[#191919] dark:text-[#F5F1E8] sm:text-2xl" : "text-2xl font-medium text-[#191919] dark:text-[#F5F1E8]") : "text-lg",
      )}
    >
      {!diary && <Scale className="h-5 w-5 text-primary" />}
      Progressão do peso
    </h2>
  );
  const body =
    logsLoading ? (
      chartLoading
    ) : logsError ? (
      <p className={cn("text-sm", diary ? "text-base text-destructive" : "text-destructive")}>
        Não foi possível carregar os registros de peso{logsErr instanceof Error && logsErr.message ? `: ${logsErr.message}` : "."}
      </p>
    ) : !hasPeso ? (
      <p className={cn("text-sm", diary ? "text-base text-[#4e5e59] dark:text-[#965d52]" : "text-muted-foreground")}>
        Nenhum registro de peso ainda.
      </p>
    ) : (
      <div className={cn("min-w-0 w-full max-w-full", diary ? "h-[19rem] sm:h-[21rem]" : "h-64")}>
        <ResponsiveContainer width="100%" height={diary ? 336 : 256} minWidth={0}>
          <LineChart data={data} margin={diary ? { top: 8, right: 12, left: 4, bottom: 28 } : undefined}>
            <CartesianGrid
              strokeDasharray={diary ? undefined : "3 3"}
              stroke={diary ? "var(--wc-grid)" : "var(--border)"}
              strokeLinecap={diary ? "round" : undefined}
              vertical={diary}
              horizontal={diary}
            />
            <XAxis
              dataKey="data"
              fontSize={diary ? 13 : 12}
              tick={axisText}
              stroke={diary ? "var(--wc-axis)" : "var(--muted-foreground)"}
              tickLine={diary ? { stroke: "var(--wc-axis)" } : undefined}
              minTickGap={diary ? 24 : 8}
              interval={diary ? 0 : 0}
              ticks={diary && diaryScale ? diaryScale.xTicks : undefined}
              tickMargin={diary ? 8 : 4}
            />
            <YAxis
              domain={diary && diaryScale ? diaryScale.domain : ["auto", "auto"]}
              ticks={diary && diaryScale ? diaryScale.yTicks : undefined}
              tickFormatter={diary ? (v) => `${v} kg` : undefined}
              fontSize={diary ? 13 : 12}
              tick={axisText}
              stroke={diary ? "var(--wc-axis)" : "var(--muted-foreground)"}
              width={diary ? 58 : 48}
              tickMargin={diary ? 6 : 4}
            />
            <Tooltip
              offset={diary ? 16 : undefined}
              allowEscapeViewBox={diary ? { x: true, y: true } : undefined}
              wrapperStyle={diary ? { outline: "none", zIndex: 2 } : undefined}
              content={diary ? <DiaryWeightChartTooltip /> : undefined}
              contentStyle={
                diary
                  ? undefined
                  : { background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)" }
              }
              labelStyle={diary ? undefined : { color: "var(--popover-foreground)" }}
            />
            <Legend
              verticalAlign={diary ? "bottom" : "top"}
              align={diary ? "center" : "center"}
              wrapperStyle={
                diary
                  ? { paddingTop: 12, fontSize: 13, fontFamily: "Work Sans, sans-serif", lineHeight: 1.2 }
                  : undefined
              }
            />
            <Line
              type="monotone"
              dataKey="Peso"
              stroke={diary ? "var(--wc-bar)" : "var(--chart-2)"}
              strokeWidth={diary ? 2.5 : 2}
              connectNulls
              dot={diary ? diaryPesoDot : { r: 3 }}
              activeDot={diary ? { r: 6, fill: "var(--wc-bar)", stroke: "#fdfbf8", strokeWidth: 2 } : undefined}
            />
            {weekly != null && (
              <Line
                type="monotone"
                dataKey="Meta"
                stroke={diary ? "var(--wc-goal)" : "var(--chart-1)"}
                strokeWidth={diary ? 2 : 2}
                strokeDasharray={diary ? "6 4" : "5 5"}
                dot={diary ? (props) => diaryMetaDot({ ...props, lastIndex: data.length - 1 }) : false}
                connectNulls
                activeDot={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  if (embedded) {
    return (
      <div className={cn("min-w-0 space-y-3 border-t border-[#4e5e59]/40 pt-5 mt-5 dark:border-[#51322c]/70", diaryWeightChartVars)}>
        {title}
        {body}
      </div>
    );
  }
  return (
    <section
      className={cn(
        "space-y-3",
        diary
          ? cn(inSlide ? "mt-0" : "mt-6", "rounded-3xl border border-[#4e5e59] bg-[#fdfbf8] p-6 sm:p-7 dark:border-[#51322c] dark:bg-[#2b2b2b]", diaryWeightChartVars)
          : "rounded-lg border p-4",
      )}
    >
      {title}
      {body}
    </section>
  );
}

/** Peso atual = registro válido (> 0) com a data mais recente. */
export function latestValidWeight(logs: { logged_on: string; weight_kg: number }[]): number | null {
  const valid = logs.filter((l) => Number(l.weight_kg) > 0).sort((a, b) => a.logged_on.localeCompare(b.logged_on));
  const last = valid[valid.length - 1];
  return last ? Number(last.weight_kg) : null;
}

type HLog = { id: string; logged_on: string; weight_kg: number; created_by: string | null; created_at: string };

export function WeightHistory({ patient }: { patient: P }) {
  const qc = useQueryClient();
  const { data: logs = [], isLoading } = useLogs(patient.id);
  const { data: userId } = useQuery({
    queryKey: ["patient-user-id", patient.id],
    queryFn: async () => {
      const { data, error } = await db.from("patients").select("user_id").eq("id", patient.id).maybeSingle();
      if (error) throw error;
      return (data?.user_id ?? null) as string | null;
    },
  });
  const [edit, setEdit] = useState<{ id: string; date: string; kg: string } | null>(null);
  const history = [...logs].sort((a, b) => b.logged_on.localeCompare(a.logged_on)) as HLog[];
  const sync = async () => {
    const { data: all } = await db.from("weight_logs").select("logged_on, weight_kg").eq("patient_id", patient.id);
    const w = latestValidWeight(all ?? []);
    if (w != null) await db.from("patients").update({ weight_kg: w }).eq("id", patient.id);
    for (const k of ["weight-logs", "patients", "patient", "latest-weights"]) qc.invalidateQueries({ queryKey: [k] });
    qc.invalidateQueries({ queryKey: ["weight-logs", patient.id] });
  };
  const save = async () => {
    if (!edit) return;
    const v = num(edit.kg);
    if (!(v > 0)) { toast.error("Informe um peso válido"); return; }
    if (history.some((l) => l.id !== edit.id && l.logged_on === edit.date)) { toast.error("Já existe um registro nessa data"); return; }
    const { error } = await db.from("weight_logs").update({ logged_on: edit.date, weight_kg: v }).eq("id", edit.id);
    if (error) { toast.error(error.message); return; }
    setEdit(null); toast.success("Registro atualizado"); await sync();
  };
  const remove = async (id: string) => {
    if (!confirm("Apagar este registro de peso?")) return;
    const { error } = await db.from("weight_logs").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Registro apagado"); await sync();
  };
  const origin = (l: HLog) => (l.created_by && l.created_by === userId ? "Paciente" : l.created_by ? "Treinador" : "Sistema");
  return (
    <section className="rounded-lg border p-4 space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Scale className="h-5 w-5 text-primary" />Histórico de pesagens</h2>
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando registros...</p> : history.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum registro.</p> : (
        <div className="max-h-96 overflow-y-auto divide-y rounded-md border">
          {history.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
              {edit?.id === l.id ? (
                <>
                  <Input type="date" className="h-8 w-40" value={edit.date} max={today()} onChange={(e) => setEdit({ ...edit, date: e.target.value })} />
                  <Input className="h-8 w-24" inputMode="decimal" value={edit.kg} onChange={(e) => setEdit({ ...edit, kg: e.target.value })} />
                  <Button size="sm" onClick={save}>Salvar</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button>
                </>
              ) : (
                <>
                  <span className="w-24 font-medium">{br(l.logged_on)}</span>
                  <span className={`w-20 font-semibold ${Number(l.weight_kg) > 0 ? "" : "text-destructive"}`}>{fmt(Number(l.weight_kg))} kg</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{origin(l)}</span>
                  <span className="text-xs text-muted-foreground">lançado {new Date(l.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
                  <div className="ml-auto flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => setEdit({ id: l.id, date: l.logged_on, kg: String(l.weight_kg).replace(".", ",") })}>Editar</Button>
                    <Button size="sm" variant="outline" className="text-destructive" onClick={() => remove(l.id)}>Apagar</Button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
