import { parsePlanNumber, vetWithoutActivity } from "@/lib/diary";
import { createFileRoute, Link, useBlocker } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { publishPatientDiet } from "@/lib/patient-notifications.functions";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Pencil, Save } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DietMealsEditor } from "@/components/DietMealsEditor";
import { RichTextEditor } from "@/components/RichText";
import { WEEKDAYS } from "@/lib/nutrition";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/profissional/dietas_/$dietId")({
  head: () => ({ meta: [{ title: "Montagem do plano — Caio Correa" }, { name: "description", content: "Monte as refeições do plano alimentar." }, { property: "og:title", content: "Montagem do plano — Caio Correa" }, { property: "og:description", content: "Monte as refeições do plano alimentar." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: DietBuilder,
});

function DietBuilder() {
  const { dietId } = Route.useParams();
  const qc = useQueryClient();
  const publishDiet = useServerFn(publishPatientDiet);
  const [dirty, setDirty] = useState(false);
  const [savedToken, setSavedToken] = useState(0);
  const [notify, setNotify] = useState(true);
  const publish = useMutation({ mutationFn: publishDiet, onSuccess: () => { qc.invalidateQueries({ queryKey: ["diet", dietId] }); qc.invalidateQueries({ queryKey: ["diets"] }); }, onError: (error) => toast.error(error.message) });
  async function saveAll() {
    if (notify) {
      try { await publish.mutateAsync({ data: { dietId } }); } catch { return false; }
      toast.success("Dieta salva. O paciente foi avisado no app e no celular.");
    } else toast.success("Dieta salva");
    setSavedToken((t) => t + 1); setDirty(false);
    return true;
  }
  const blocker = useBlocker({ shouldBlockFn: () => dirty, withResolver: true, enableBeforeUnload: () => dirty });
  const { data: d, isLoading } = useQuery({
    queryKey: ["diet", dietId],
    queryFn: async () => {
      const { data, error } = await supabase.from("diets").select("*, patients(full_name, weight_kg)").eq("id", dietId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  async function saveName() {
    const v = name.trim();
    if (!v) { toast.error("Informe um nome para o plano."); return; }
    const { error } = await supabase.from("diets").update({ name: v }).eq("id", dietId);
    if (error) { toast.error(error.message); return; }
    setEditing(false);
    toast.success("Plano renomeado");
    qc.invalidateQueries({ queryKey: ["diet", dietId] });
    qc.invalidateQueries({ queryKey: ["diets"] });
  }
  if (isLoading) return <p className="text-muted-foreground">Carregando...</p>;
  if (!d) return <p className="text-muted-foreground">Plano não encontrado.</p>;
  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/profissional/dietas"><ArrowLeft className="h-4 w-4" /> Voltar aos planos</Link></Button>
      <div>
        <p className="text-xs uppercase tracking-[0.3em] text-accent">{d.patients?.full_name}</p>
        {editing ? (
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); saveName(); }}>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="Novo nome do plano" className="max-w-xs" />
            <Button type="submit" size="sm">Salvar</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancelar</Button>
          </form>
        ) : (
          <h1 className="flex items-center gap-2 text-3xl font-bold">
            {d.name}
            <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Renomear plano" onClick={() => { setName(d.name); setEditing(true); }}>
              <Pencil className="h-4 w-4" />
            </Button>
          </h1>
        )}
        <p className="text-sm text-muted-foreground">
          {d.strategy ?? "Sem estratégia"} · {WEEKDAYS.filter((w) => (d.days_of_week ?? []).includes(w.value)).map((w) => w.short).join(", ")}
        </p>
      </div>
      <div className="rounded-xl border bg-card p-6">
        <MacroTargetsEditor diet={d} onSaved={() => qc.invalidateQueries({ queryKey: ["diet", dietId] })} />
        <DietCoverStats diet={d} onSaved={() => qc.invalidateQueries({ queryKey: ["diet", dietId] })} />
        <DietMealsEditor dietId={d.id} targets={{ kcal: d.target_kcal, carbs: d.target_carbs, protein: d.target_protein, fat: d.target_fat, fiber: d.target_fiber }} weightKg={d.patients?.weight_kg ?? null} savedToken={savedToken} onDirtyChange={setDirty} />
      </div>
      <DietGeneralNotes diet={d} onSaved={() => qc.invalidateQueries({ queryKey: ["diet", dietId] })} />
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-3 rounded-xl border bg-card p-3 shadow-md">
        {dirty && <span className="mr-auto text-xs font-medium text-accent">Alterações não salvas</span>}
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={notify} onCheckedChange={(v) => setNotify(v === true)} aria-label="Notificar paciente sobre a atualização" />Notificar paciente sobre a atualização</label>
        <Button disabled={publish.isPending} onClick={saveAll}><Save className="h-4 w-4" />{publish.isPending ? "Salvando..." : "Salvar"}</Button>
      </div>
      <AlertDialog open={blocker.status === "blocked"}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair sem salvar?</AlertDialogTitle>
            <AlertDialogDescription>Há alterações nesta dieta que ainda não foram salvas{notify ? " nem avisadas ao paciente" : ""}.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>Permanecer</AlertDialogCancel>
            <Button variant="outline" onClick={() => blocker.proceed?.()}>Sair sem salvar</Button>
            <AlertDialogAction onClick={async () => { if (await saveAll()) blocker.proceed?.(); else blocker.reset?.(); }}>Salvar e sair</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

type MacroDiet = { id: string; target_kcal: number | null; target_carbs: number | null; target_protein: number | null; target_fat: number | null; target_fiber: number | null };

function MacroTargetsEditor({ diet, onSaved }: { diet: MacroDiet; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState({ carbs: "", protein: "", fat: "", fiber: "" });
  const [saving, setSaving] = useState(false);
  const num = (s: string) => { const n = Number(s.replace(",", ".")); return s.trim() === "" || !Number.isFinite(n) || n < 0 ? null : n; };
  const kcal = Math.round((num(v.carbs) ?? 0) * 4 + (num(v.protein) ?? 0) * 4 + (num(v.fat) ?? 0) * 9);
  async function save() {
    const c = num(v.carbs), p = num(v.protein), f = num(v.fat);
    if (c == null || p == null || f == null) { toast.error("Informe carboidratos, proteínas e gorduras em gramas."); return; }
    setSaving(true);
    const { error } = await supabase.from("diets").update({ target_carbs: Math.round(c), target_protein: Math.round(p), target_fat: Math.round(f), target_fiber: num(v.fiber) != null ? Math.round(num(v.fiber)!) : null, target_kcal: kcal }).eq("id", diet.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Macros atualizados"); setEditing(false); onSaved();
  }
  if (!editing) return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm">Meta: {diet.target_kcal ?? "—"} kcal · C {diet.target_carbs ?? "—"} · P {diet.target_protein ?? "—"} · G {diet.target_fat ?? "—"} · F {diet.target_fiber ?? "—"}</p>
      <Button size="sm" variant="ghost" onClick={() => { setV({ carbs: diet.target_carbs?.toString() ?? "", protein: diet.target_protein?.toString() ?? "", fat: diet.target_fat?.toString() ?? "", fiber: diet.target_fiber?.toString() ?? "" }); setEditing(true); }}><Pencil className="mr-1 h-3.5 w-3.5" />Editar macros</Button>
    </div>
  );
  const fields = [["carbs", "Carboidratos (g)"], ["protein", "Proteínas (g)"], ["fat", "Gorduras (g)"], ["fiber", "Fibras (g)"]] as const;
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="grid gap-2 sm:grid-cols-4">
        {fields.map(([k, label]) => (
          <div key={k} className="space-y-1">
            <label htmlFor={`macro-${k}`} className="text-xs">{label}</label>
            <Input id={`macro-${k}`} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <p className="text-sm">Calorias totais: <strong>{kcal} kcal</strong> <span className="text-xs text-muted-foreground">(C×4 + P×4 + G×9)</span></p>
      <div className="flex gap-2">
        <Button size="sm" onClick={save} disabled={saving}>{saving ? "Salvando..." : "Salvar macros"}</Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancelar</Button>
      </div>
    </div>
  );
}

const GENERAL_FIELDS = [
  { k: "water_intake", label: "Ingestão de água" },
  { k: "free_meal", label: "Refeição livre" },
  { k: "supplements", label: "Suplementos & Manipulados" },
  { k: "general_guidelines", label: "Orientações gerais" },
] as const;

function DietGeneralNotes({ diet, onSaved }: { diet: { id: string } & Partial<Record<(typeof GENERAL_FIELDS)[number]["k"], string | null>>; onSaved: () => void }) {
  const [vals, setVals] = useState(() => Object.fromEntries(GENERAL_FIELDS.map((f) => [f.k, diet[f.k] ?? ""])) as Record<string, string>);
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    const payload = Object.fromEntries(GENERAL_FIELDS.map((f) => [f.k, vals[f.k]?.trim() || null])) as Record<(typeof GENERAL_FIELDS)[number]["k"], string | null>;
    const { error } = await supabase.from("diets").update(payload).eq("id", diet.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Observações gerais salvas"); onSaved();
  }
  return (
    <div className="space-y-4 rounded-xl border bg-card p-6">
      <div>
        <h2 className="text-xl font-bold">Observações gerais da dieta</h2>
        <p className="text-xs text-muted-foreground">Campos vazios não aparecem para o paciente.</p>
      </div>
      {GENERAL_FIELDS.map((f) => (
        <div key={f.k} className="space-y-1">
          <label htmlFor={f.k} className="text-sm font-medium">{f.label}</label>
          <RichTextEditor id={f.k} value={vals[f.k] ?? ""} onChange={(v) => setVals({ ...vals, [f.k]: v })} />
        </div>
      ))}
      <Button onClick={save} disabled={saving}>{saving ? "Salvando..." : "Salvar observações"}</Button>
    </div>
  );
}

const COVER_FIELDS = [
  { k: "patient_weight_kg", label: "Peso no início do plano (kg)" },
  { k: "geb_kcal", label: "GEB (kcal)" },
  { k: "calorie_adjustment_kcal", label: "Ajuste calórico (kcal)" },
  { k: "target_kcal", label: "Meta calórica (kcal)" },
] as const;

type CoverDiet = { id: string } & Partial<Record<(typeof COVER_FIELDS)[number]["k"], number | null>>;

function DietCoverStats({ diet, onSaved }: { diet: CoverDiet; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const start = () => {
    setVals(Object.fromEntries(COVER_FIELDS.map((f) => [f.k, diet[f.k]?.toString() ?? ""])));
    setEditing(true);
  };
  async function save() {
    const entries = COVER_FIELDS.map((f) => {
      const raw = vals[f.k] ?? "";
      return [f.k, parsePlanNumber(raw, f.k === "patient_weight_kg" ? "weight" : "kcal")] as const;
    });
    const invalid = entries.some(([key, value]) => (vals[key]?.trim() && value == null) || (key === "geb_kcal" && value != null && value < 100) || ((key === "patient_weight_kg" || key === "target_kcal") && value != null && value <= 0));
    if (invalid) { toast.error("Confira os valores. O GEB deve ser informado em kcal, por exemplo 1897 ou 1.897."); return; }
    const payload = Object.fromEntries(entries) as Record<(typeof COVER_FIELDS)[number]["k"], number | null>;
    setSaving(true);
    const { error } = await supabase.from("diets").update(payload).eq("id", diet.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Dados do plano atualizados");
    setEditing(false);
    onSaved();
  }
  return (
    <div className="mt-2 space-y-2 rounded-lg bg-secondary/60 p-3 text-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-accent">Dados do cálculo</p>
        {!editing && <Button size="sm" variant="ghost" onClick={start}><Pencil className="mr-1 h-3.5 w-3.5" />Editar</Button>}
      </div>
      {editing ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {COVER_FIELDS.map((f) => (
            <div key={f.k} className="space-y-1">
              <label htmlFor={`cover-${f.k}`} className="text-xs">{f.label}</label>
              <Input id={`cover-${f.k}`} inputMode="decimal" value={vals[f.k] ?? ""} onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} />
            </div>
          ))}
          <div className="flex gap-2 sm:col-span-2">
            <Button size="sm" onClick={save} disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span>Peso: <strong>{diet.patient_weight_kg != null ? `${diet.patient_weight_kg} kg` : "—"}</strong>{(diet as { weight_corrected?: boolean }).weight_corrected && <span className="ml-1 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent-foreground">Peso corrigido</span>}</span>
          <span>GEB: <strong>{diet.geb_kcal != null ? `${diet.geb_kcal} kcal` : "—"}</strong></span>
          <span>Ajuste: <strong>{diet.calorie_adjustment_kcal != null ? `${diet.calorie_adjustment_kcal} kcal` : "—"}</strong></span>
          <span>VET sem atividade: <strong>{(() => { const v = vetWithoutActivity(diet.geb_kcal, diet.calorie_adjustment_kcal); return v != null ? `${Math.round(v)} kcal` : "—"; })()}</strong></span>
          <span>Meta calórica: <strong>{diet.target_kcal != null ? `${diet.target_kcal} kcal` : "—"}</strong></span>
        </div>
      )}
    </div>
  );
}
