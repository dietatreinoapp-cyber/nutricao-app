import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Download, FileJson, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { downloadBlob, toCsv } from "@/lib/backup-export";

export const Route = createFileRoute("/_authenticated/profissional/backup")({
  head: () => ({ meta: [
    { title: "Backup e exportação — Caio Correa" },
    { name: "description", content: "Baixe uma cópia dos pacientes, dietas, pagamentos e avaliações." },
    { property: "og:title", content: "Backup e exportação — Caio Correa" },
    { property: "og:description", content: "Baixe uma cópia dos pacientes, dietas, pagamentos e avaliações." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: BackupPage,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRow = any;

const TABLES = ["patients", "patient_monitoring", "patient_reminders", "diets", "meals", "meal_items", "meal_snack_options",
  "snack_options", "snack_option_items", "physical_assessments", "weight_logs", "weekly_checkins", "workout_logs",
  "daily_journal", "daily_meal_logs", "consultancy_weeks"] as const;

type Raw = Record<(typeof TABLES)[number] | "foods_used", AnyRow[]>;

async function fetchAll(table: string): Promise<AnyRow[]> {
  const out: AnyRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await (supabase.from as any)(table).select("*").range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function fetchFoodsByIds(ids: string[]): Promise<AnyRow[]> {
  const out: AnyRow[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from("foods").select("*").in("id", ids.slice(i, i + 200));
    if (error) throw error;
    out.push(...(data ?? []));
  }
  return out;
}

function stamp() { return new Date().toISOString().slice(0, 10); }

function BackupPage() {
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<{ raw: Raw; json: Blob } | null>(null);

  async function prepare() {
    setBusy(true);
    try {
      const raw = {} as Raw;
      for (const t of TABLES) raw[t] = await fetchAll(t);
      const foodIds = [...new Set([...raw.meal_items, ...raw.snack_option_items].map((i) => i.food_id))];
      raw.foods_used = await fetchFoodsByIds(foodIds);
      const foods = new Map(raw.foods_used.map((f) => [f.id, f]));
      const by = (rows: AnyRow[], key: string): Record<string, AnyRow[]> => rows.reduce((m, r) => { (m[r[key]] ??= []).push(r); return m; }, {} as Raw);
      const dietsBy = by(raw.diets, "patient_id"), mealsBy = by(raw.meals, "diet_id"), itemsBy = by(raw.meal_items, "meal_id");
      const monBy = new Map(raw.patient_monitoring.map((m) => [m.patient_id, m]));
      const patients = raw.patients.map((p) => ({
        ...p,
        monitoring: monBy.get(p.id) ?? null,
        diets: ((dietsBy[p.id] ?? []) as AnyRow[]).sort((a, b) => (b.created_at > a.created_at ? 1 : -1)).map((d) => ({
          ...d,
          meals: ((mealsBy[d.id] ?? []) as AnyRow[]).sort((a, b) => a.position - b.position).map((m) => ({
            ...m,
            items: ((itemsBy[m.id] ?? []) as AnyRow[]).sort((a, b) => a.position - b.position).map((i) => ({ ...i, food: foods.get(i.food_id) ?? null })),
          })),
        })),
        physical_assessments: raw.physical_assessments.filter((a) => a.patient_id === p.id),
        weight_logs: raw.weight_logs.filter((a) => a.patient_id === p.id),
        weekly_checkins: raw.weekly_checkins.filter((a) => a.patient_id === p.id),
      }));
      const doc = { exported_at: new Date().toISOString(), format: "ccg-backup-v1", note: "Macros dos alimentos por 100 g.", patients, tables: raw };
      setReady({ raw, json: new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }) });
      toast.success("Backup pronto para baixar.");
    } catch (e) {
      toast.error("Não foi possível gerar o backup: " + (e as Error).message);
    } finally { setBusy(false); }
  }

  function csv(name: string, rows: AnyRow[]) {
    downloadBlob(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }), `${name}-${stamp()}.csv`);
  }

  const r = ready?.raw;
  const patientName = (id: string) => r?.patients.find((p) => p.id === id)?.full_name ?? "";
  const pacientesCsv = () => csv("pacientes", r!.patients.map((p) => ({
    nome: p.full_name, email: p.email, nascimento: p.birth_date, sexo: p.sex, peso_kg: p.weight_kg, altura_cm: p.height_cm,
    gordura_pct: p.body_fat_pct, objetivo: p.goal, servico: p.service_type, inicio_plano: p.plan_start_date, bloqueado: p.access_blocked, observacoes: p.notes,
  })));
  const financeiroCsv = () => csv("financeiro", r!.patients.map((p) => ({
    paciente: p.full_name, servico: p.service_type, ciclo: p.billing_cycle, valor: p.plan_price, vencimento: p.payment_due_date,
    inicio_plano: p.plan_start_date, acesso_bloqueado: p.access_blocked,
  })));
  const dietasCsv = () => {
    const meals = new Map(r!.meals.map((m) => [m.id, m]));
    const diets = new Map(r!.diets.map((d) => [d.id, d]));
    const foods = new Map(r!.foods_used.map((f) => [f.id, f]));
    csv("dietas", r!.meal_items.map((i) => {
      const m = meals.get(i.meal_id), d = m && diets.get(m.diet_id), f = foods.get(i.food_id);
      return { paciente: d ? patientName(d.patient_id) : "", dieta: d?.name, ativa: d?.is_active, inicio: d?.start_date, fim: d?.end_date,
        meta_kcal: d?.target_kcal, refeicao: m?.name, horario: m?.time_of_day, substituta: !!m?.parent_meal_id, alimento: f?.name, gramas: i.grams,
        kcal_100g: f?.kcal, carb_100g: f?.carbs, prot_100g: f?.protein, gord_100g: f?.fat, obs: i.notes };
    }));
  };
  const avaliacoesCsv = () => csv("avaliacoes", r!.physical_assessments.map((a) => ({
    paciente: patientName(a.patient_id), data: a.assessed_on, peso_kg: a.weight_kg, gordura_pct: a.body_fat_pct,
    circunferencias: a.circumferences, dobras: a.skinfolds, obs: a.notes })));
  const pesosCsv = () => csv("pesos", r!.weight_logs.map((w) => ({ paciente: patientName(w.patient_id), data: w.logged_on, peso_kg: w.weight_kg })));

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <div>
        <h1 className="font-display text-2xl font-semibold">Backup e exportação</h1>
        <p className="text-sm text-muted-foreground">Guarde uma cópia dos seus dados no computador ou Google Drive. Recomendado: uma vez por semana.</p>
      </div>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><ShieldCheck className="h-5 w-5 text-primary" /> 1. Gerar backup</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">Reúne pacientes, todas as dietas com refeições e gramas, dados financeiros, avaliações, pesos, check-ins, treinos e diário.</p>
          <Button onClick={prepare} disabled={busy}>{busy ? "Gerando..." : ready ? "Gerar novamente" : "Gerar backup"}</Button>
          {r && <p className="text-sm">{r.patients.length} pacientes · {r.diets.length} dietas · {r.physical_assessments.length} avaliações</p>}
        </CardContent>
      </Card>
      {ready && (
        <Card>
          <CardHeader><CardTitle className="text-lg">2. Baixar arquivos</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Button onClick={() => downloadBlob(ready.json, `backup-completo-${stamp()}.json`)}><FileJson className="h-4 w-4" /> Backup completo (JSON)</Button>
              <p className="mt-1 text-xs text-muted-foreground">Arquivo único para importar em outro aplicativo.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {[["Pacientes", pacientesCsv], ["Financeiro", financeiroCsv], ["Dietas", dietasCsv], ["Avaliações", avaliacoesCsv], ["Pesos", pesosCsv]].map(([l, fn]) => (
                <Button key={l as string} variant="outline" size="sm" onClick={fn as () => void}><FileSpreadsheet className="h-4 w-4" /> {l as string}</Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground"><Download className="mr-1 inline h-3 w-3" />Planilhas abrem no Excel ou Google Planilhas. Fotos das avaliações não são incluídas.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
