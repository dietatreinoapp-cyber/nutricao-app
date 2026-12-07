import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { patientsQuery, professionalId } from "./profissional.index";
import { WEEKDAYS, emptyMacros, fmt, macrosFor, sumMacros, type Macros } from "@/lib/nutrition";
import { DatePickerField } from "@/components/DatePickerField";
import { dietStatus } from "@/lib/diet-validity";
import { Copy, MoreHorizontal, Pencil, Power, Trash2, UserPlus } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { vetWithoutActivity } from "@/lib/diary";

export const Route = createFileRoute("/_authenticated/profissional/dietas")({
  head: () => ({ meta: [{ title: "Criação de dietas — Caio Correa" }, { name: "description", content: "Crie planos alimentares para seus pacientes." }, { property: "og:title", content: "Criação de dietas — Caio Correa" }, { property: "og:description", content: "Crie planos alimentares para seus pacientes." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Diets,
});

export function Diets({ initialPatientId = "" }: { initialPatientId?: string } = {}) {
  const qc = useQueryClient();
  const { data: patients = [] } = useQuery(patientsQuery);
  const { data: diets = [] } = useQuery({
    queryKey: ["diets"],
    queryFn: async () => {
      const userId = await professionalId();
      const { data, error } = await supabase.from("diets").select("*, patients(full_name)").eq("professional_id", userId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const [f, setF] = useState({ patient_id: initialPatientId });
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const patientDietIds = diets.filter((d) => d.patient_id === f.patient_id).map((d) => d.id);
  const { data: totals = {} } = useQuery({
    queryKey: ["diet-totals", patientDietIds],
    enabled: patientDietIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("meals").select("diet_id,parent_meal_id,meal_items(grams,foods(kcal,carbs,protein,fat,fiber))").in("diet_id", patientDietIds);
      if (error) throw error;
      const out: Record<string, Macros> = {};
      for (const m of data ?? []) {
        if (m.parent_meal_id) continue;
        const mm = sumMacros((m.meal_items ?? []).filter((i) => i.foods).map((i) => macrosFor(i.foods!, Number(i.grams))));
        out[m.diet_id] = sumMacros([out[m.diet_id] ?? emptyMacros(), mm]);
      }
      return out;
    },
  });
  async function setValidity(id: string, field: "start_date" | "end_date", v: string) {
    const diet = diets.find((x) => x.id === id);
    const start = field === "start_date" ? v || null : diet?.start_date ?? null;
    const end = field === "end_date" ? v || null : diet?.end_date ?? null;
    if (start && end && end < start) {
      toast.error("A data de fim precisa ser igual ou posterior à de início.");
      return;
    }
    const patch = field === "start_date" ? { start_date: v || null } : { end_date: v || null };
    const { error } = await supabase.from("diets").update(patch).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Validade salva");
    qc.invalidateQueries({ queryKey: ["diets"] });
  }

  async function duplicate(d: (typeof diets)[number], targetPatientId?: string) {
    const { data: u } = await supabase.auth.getUser();
    const { id: _id, created_at: _c, updated_at: _u, patients: _p, ...rest } = d;
    const other = targetPatientId && targetPatientId !== d.patient_id;
    const { data: nd, error } = await supabase.from("diets").insert({ ...rest, patient_id: targetPatientId ?? d.patient_id, professional_id: u.user!.id, name: other ? d.name : `${d.name} (cópia)` }).select("id").single();
    if (error || !nd) { toast.error(error?.message ?? "Erro ao duplicar"); return; }
    const { data: meals = [] } = await supabase.from("meals").select("*, meal_items(*), meal_snack_options(snack_id,variation_index)").eq("diet_id", d.id).order("position");
    const map = new Map<string, string>();
    const ordered = [...(meals ?? [])].sort((x, y) => Number(!!x.parent_meal_id) - Number(!!y.parent_meal_id));
    for (const m of ordered) {
      const { data: nm, error: e } = await supabase.from("meals").insert({ diet_id: nd.id, name: m.name, notes: m.notes ?? null, time_of_day: m.time_of_day, position: m.position, parent_meal_id: m.parent_meal_id ? map.get(m.parent_meal_id) ?? null : null }).select("id").single();
      if (e || !nm) { toast.error(e?.message ?? "Erro ao duplicar refeição"); return; }
      map.set(m.id, nm.id);
      if (m.meal_items.length) await supabase.from("meal_items").insert(m.meal_items.map((i) => ({ meal_id: nm.id, food_id: i.food_id, grams: i.grams, position: i.position, notes: i.notes ?? null })));
      if (m.meal_snack_options.length) {
        const { error: linksError } = await supabase.from("meal_snack_options").insert(m.meal_snack_options.map((link) => ({ meal_id: nm.id, snack_id: link.snack_id, variation_index: link.variation_index })));
        if (linksError) { toast.error(`Não foi possível copiar as opções de lanches: ${linksError.message}`); return; }
      }
    }
    toast.success(other ? "Plano copiado para o paciente" : "Plano duplicado");
    qc.invalidateQueries({ queryKey: ["diets"] });
  }

  async function rename(id: string) {
    const name = renameValue.trim();
    if (!name) { toast.error("Informe um nome para o plano."); return; }
    const { error } = await supabase.from("diets").update({ name }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    setRenamingId(null);
    toast.success("Plano renomeado");
    qc.invalidateQueries({ queryKey: ["diets"] });
    qc.invalidateQueries({ queryKey: ["diet", id] });
  }

  async function toggleActive(id: string, active: boolean) {
    const { error } = await supabase.from("diets").update({ is_active: active }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(active ? "Plano ativado" : "Plano inativado");
    qc.invalidateQueries({ queryKey: ["diets"] });
  }

  async function remove(id: string, name: string) {
    if (!confirm(`Excluir o plano "${name}" e todas as suas refeições?`)) return;
    const { data: meals } = await supabase.from("meals").select("id").eq("diet_id", id);
    const ids = (meals ?? []).map((m) => m.id);
    if (ids.length) {
      await supabase.from("meal_items").delete().in("meal_id", ids);
      await supabase.from("meals").delete().eq("diet_id", id).not("parent_meal_id", "is", null);
      await supabase.from("meals").delete().eq("diet_id", id);
    }
    const { error } = await supabase.from("diets").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Plano excluído");
    qc.invalidateQueries({ queryKey: ["diets"] });
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.3em] text-accent">Planos alimentares</p>
        <h1 className="text-3xl font-bold">Criação de dietas</h1>
      </div>
      <div className="rounded-xl border bg-card p-6">
        <div className="space-y-1.5 md:max-w-md">
          <Label>Paciente</Label>
          <Select value={f.patient_id} onValueChange={(v) => setF({ patient_id: v })}>
            <SelectTrigger aria-label="Paciente"><SelectValue placeholder="Selecione" /></SelectTrigger>
            <SelectContent>{patients.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {f.patient_id && <div className="grid gap-4 md:grid-cols-2">
        {diets.filter((d) => d.patient_id === f.patient_id).map((d) => (
          <div key={d.id} className="flex flex-col rounded-xl border bg-card p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {renamingId === d.id ? (
                  <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); rename(d.id); }}>
                    <Input autoFocus value={renameValue} onChange={(e) => setRenameValue(e.target.value)} aria-label="Novo nome do plano" className="h-8 w-48" />
                    <Button type="submit" size="sm" className="h-8">Salvar</Button>
                    <Button type="button" variant="ghost" size="sm" className="h-8" onClick={() => setRenamingId(null)}>Cancelar</Button>
                  </form>
                ) : (
                  <h3 className="font-bold">{d.name}</h3>
                )}
                <p className="text-sm text-muted-foreground">{d.patients?.full_name}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {(() => { const s = dietStatus(d); return s === "ativo" ? <Badge className="bg-accent text-accent-foreground">Ativo</Badge> : s === "agendado" ? <Badge variant="secondary">Agendado</Badge> : s === "vencido" ? <Badge variant="destructive">Vencido</Badge> : <Badge variant="outline">Inativo</Badge>; })()}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Mais opções"><MoreHorizontal className="h-4 w-4" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onSelect={() => { setRenamingId(d.id); setRenameValue(d.name); }}><Pencil className="mr-2 h-4 w-4" />Renomear</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => duplicate(d)}><Copy className="mr-2 h-4 w-4" />Duplicar plano</DropdownMenuItem>
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger><UserPlus className="mr-2 h-4 w-4" />Copiar para outro paciente</DropdownMenuSubTrigger>
                      <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                        {patients.filter((p) => p.id !== d.patient_id).map((p) => <DropdownMenuItem key={p.id} onSelect={() => duplicate(d, p.id)}>{p.full_name}</DropdownMenuItem>)}
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => toggleActive(d.id, !d.is_active)}><Power className="mr-2 h-4 w-4" />{d.is_active ? "Inativar" : "Ativar"}</DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => remove(d.id, d.name)}><Trash2 className="mr-2 h-4 w-4" />Excluir</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <div className="mt-4 rounded-lg bg-muted/50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Meta</p>
              <p className="text-lg font-bold leading-tight text-foreground">
                {d.target_kcal != null ? fmt(Number(d.target_kcal)) : "—"} kcal
                <span className="ml-2 text-sm font-semibold">· C {d.target_carbs ?? "—"}g · P {d.target_protein ?? "—"}g · G {d.target_fat ?? "—"}g · F {d.target_fiber ?? "—"}g</span>
              </p>
              {(() => { const t = totals[d.id] ?? emptyMacros(); return (
                <p className="mt-1 text-sm font-medium text-primary">
                  No plano: {fmt(t.kcal)} kcal · C {fmt(t.carbs, 1)} · P {fmt(t.protein, 1)} · G {fmt(t.fat, 1)} · F {fmt(t.fiber, 1)}
                </p>
              ); })()}
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground/80">
              Peso base {d.patient_weight_kg != null ? `${fmt(d.patient_weight_kg, 1)} kg` : "—"} · GEB {d.geb_kcal != null ? `${fmt(d.geb_kcal)} kcal` : "—"} · Ajuste {d.calorie_adjustment_kcal != null ? `${fmt(d.calorie_adjustment_kcal)} kcal` : "—"} · VET {(() => { const vet = vetWithoutActivity(d.geb_kcal, d.calorie_adjustment_kcal); return vet != null ? `${fmt(vet)} kcal` : "—"; })()}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground/80">
              {WEEKDAYS.filter((w) => (d.days_of_week ?? []).includes(w.value)).map((w) => w.short).join(", ") || "Nenhum dia"}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <DatePickerField id={`ini-${d.id}`} label="Início" value={d.start_date} maxDate={d.end_date} placeholder="Sem data" onChange={(v) => setValidity(d.id, "start_date", v)} />
              <DatePickerField id={`fim-${d.id}`} label="Fim" value={d.end_date} minDate={d.start_date} placeholder="Sem data" onChange={(v) => setValidity(d.id, "end_date", v)} />
            </div>
            <Button asChild className="mt-4 w-full font-semibold">
              <Link to="/profissional/dietas/$dietId" params={{ dietId: d.id }}>Montar refeições</Link>
            </Button>
          </div>
        ))}
        {diets.every((d) => d.patient_id !== f.patient_id) && <p className="text-muted-foreground">Nenhum plano para este paciente.</p>}
      </div>}
    </div>
  );
}
