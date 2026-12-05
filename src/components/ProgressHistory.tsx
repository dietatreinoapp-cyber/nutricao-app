import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { waterGoalMl } from "@/lib/diary";
import { dietStatus } from "@/lib/diet-validity";
import { checkinEstimates } from "@/lib/monitoring";
import { Info } from "lucide-react";
import { WeightChart } from "@/components/WeightTracking";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const PERIODS = [
  { key: 7, label: "7 dias" },
  { key: 30, label: "30 dias" },
  { key: 90, label: "90 dias" },
  { key: 0, label: "Todo o período" },
] as const;
const MACROS = [
  { key: "carbs", label: "Carboidratos" },
  { key: "protein", label: "Proteínas" },
  { key: "fat", label: "Gorduras" },
  { key: "water", label: "Água" },
] as const;
type MacroKey = (typeof MACROS)[number]["key"];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const short = (s: string) => s.slice(8, 10) + "/" + s.slice(5, 7);

type P = { id: string; weight_kg: number | null };

export function ProgressHistory({ patient }: { patient: P }) {
  const [days, setDays] = useState<number>(30);
  const [macro, setMacro] = useState<MacroKey>("carbs");
  const { data } = useQuery({
    queryKey: ["progress-history", patient.id, days],
    queryFn: async () => {
      const from = days ? iso(new Date(Date.now() - (days - 1) * 86400000)) : "1900-01-01";
      const [m, j, w, p, d, ck] = await Promise.all([
        db.from("daily_meal_logs").select("log_date, kcal, carbs, protein, fat").eq("patient_id", patient.id).gte("log_date", from),
        db.from("daily_journal").select("log_date, water_ml, water_goal_ml").eq("patient_id", patient.id).gte("log_date", from),
        db.from("workout_logs").select("log_date, kcal").eq("patient_id", patient.id).gte("log_date", from),
        db.from("patients").select("daily_water_goal_ml").eq("id", patient.id).maybeSingle(),
        db.from("diets").select("target_kcal, target_carbs, target_protein, target_fat, is_active, start_date, end_date").eq("patient_id", patient.id),
        db.from("weekly_checkins").select("week_date, diet_mode, estimated_daily_kcal").eq("patient_id", patient.id).eq("diet_mode", "estimativa"),
      ]);
      const active = ((d.data ?? []) as { target_kcal: number | null; target_carbs: number | null; target_protein: number | null; target_fat: number | null; is_active: boolean; start_date: string | null; end_date: string | null }[])
        .find((x) => dietStatus(x) === "ativo");
      const meta = active?.target_kcal ?? null;
      const mm = (v: number | null | undefined) => (v ? Math.round(Number(v)) : undefined);
      const map = new Map<string, { date: string; kcal: number; carbs: number; protein: number; fat: number; water: number; waterGoal: number; burned: number; estimated?: boolean }>();
      const get = (date: string) => {
        if (!map.has(date)) map.set(date, { date, kcal: 0, carbs: 0, protein: 0, fat: 0, water: 0, waterGoal: waterGoalMl(p.data?.daily_water_goal_ml), burned: 0 });
        return map.get(date)!;
      };
      for (const r of m.data ?? []) { const x = get(r.log_date); x.kcal += Number(r.kcal); x.carbs += Number(r.carbs ?? 0); x.protein += Number(r.protein ?? 0); x.fat += Number(r.fat ?? 0); }
      for (const r of j.data ?? []) { const x = get(r.log_date); x.water = r.water_ml; x.waterGoal = waterGoalMl(p.data?.daily_water_goal_ml, r.water_goal_ml); }
      for (const r of w.data ?? []) get(r.log_date).burned += Number(r.kcal);
      const est = checkinEstimates(ck.data ?? []);
      for (const [date, kcal] of est.days) if (date >= from && date <= iso(new Date())) { const x = get(date); x.kcal = kcal; x.estimated = true; }
      const ranges = est.ranges.filter((r) => r.to >= from);
      const rows = [...map.values()].sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({
        ...r, label: short(r.date), kcal: r.estimated ? undefined : Math.round(r.kcal), kcalEst: r.estimated ? Math.round(r.kcal) : undefined, burned: Math.round(r.burned), meta: meta ? Math.round(Number(meta)) : undefined,
        carbs: Math.round(r.carbs), protein: Math.round(r.protein), fat: Math.round(r.fat),
        carbsMeta: mm(active?.target_carbs), proteinMeta: mm(active?.target_protein), fatMeta: mm(active?.target_fat),
      }));
      return { rows, ranges };
    },
  });
  const rows = data?.rows ?? [];
  const ranges = data?.ranges ?? [];
  const empty = <p className="text-sm text-muted-foreground">Sem registros no período.</p>;
  const grid = <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <button key={p.key} type="button" onClick={() => setDays(p.key)}
            className={`rounded-full border px-3 py-1 text-sm ${days === p.key ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}>
            {p.label}
          </button>
        ))}
      </div>

      <Card title="Ingestão calórica (kcal)" note={ranges.length ? (
        <ul className="space-y-1">{ranges.map((r) => (
          <li key={r.from} className="flex items-start gap-1.5 rounded-md border border-dashed border-accent bg-accent/10 px-2 py-1 text-xs"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />Do dia {short(r.from)} ao dia {short(r.to)}, as calorias são uma estimativa com base no registro simplificado do check-in semanal (~{r.kcal.toLocaleString("pt-BR")} kcal/dia).</li>
        ))}</ul>
      ) : undefined}>
        {rows.some((r) => r.kcal || r.kcalEst) ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows}>{grid}
              <XAxis dataKey="label" fontSize={11} /><YAxis fontSize={11} width={40} /><Tooltip contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)" }} labelStyle={{ color: "var(--popover-foreground)" }} /><Legend />
              <Bar dataKey="kcal" name="Consumidas" stackId="k" fill="var(--accent)" />
              {ranges.length > 0 && <Bar dataKey="kcalEst" name="Estimativa (registro simplificado)" stackId="k" fill="var(--accent)" fillOpacity={0.4} stroke="var(--accent)" strokeDasharray="4 3" />}
              <Line dataKey="meta" name="Meta planejada" stroke="var(--chart-2)" strokeWidth={2} strokeDasharray="5 5" dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : empty}
      </Card>

      <Card title={macro === "water" ? "Evolução do consumo de água (ml/dia)" : `Evolução de ${MACROS.find((x) => x.key === macro)!.label.toLowerCase()} (g/dia)`}
        action={<div className="flex gap-1">{MACROS.map((x) => (
          <button key={x.key} type="button" onClick={() => setMacro(x.key)}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${macro === x.key ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}>{x.label}</button>
        ))}</div>}>
        {rows.some((r) => r[macro]) ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows}>{grid}
              <XAxis dataKey="label" fontSize={11} /><YAxis fontSize={11} width={macro === "water" ? 48 : 40} /><Tooltip contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)" }} labelStyle={{ color: "var(--popover-foreground)" }} /><Legend />
              <Bar dataKey={macro} name={macro === "water" ? "Consumido (ml)" : "Consumido"} fill="var(--accent)" />
              <Line dataKey={macro === "water" ? "waterGoal" : `${macro}Meta`} name="Meta planejada" stroke="var(--chart-2)" strokeWidth={2} strokeDasharray="5 5" dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : empty}
      </Card>

      <Card title="Gasto calórico nos treinos (kcal)">
        {rows.some((r) => r.burned) ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows}>{grid}
              <XAxis dataKey="label" fontSize={11} /><YAxis fontSize={11} width={40} /><Tooltip contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)" }} labelStyle={{ color: "var(--popover-foreground)" }} />
              <Bar dataKey="burned" name="Gasto ativo" fill="var(--accent)" />
            </BarChart>
          </ResponsiveContainer>
        ) : empty}
      </Card>

      <WeightChart patient={patient} />
    </div>
  );
}

function Card({ title, children, action, note }: { title: string; children: React.ReactNode; action?: React.ReactNode; note?: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-display font-semibold">{title}</h3>{action}</div>
      {note}
      <div className="h-56">{children}</div>
    </section>
  );
}

