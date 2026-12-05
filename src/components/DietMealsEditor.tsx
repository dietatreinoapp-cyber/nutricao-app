import { fetchAllFoods } from "@/lib/foods-api";
import { searchBrandedFoods } from "@/lib/branded-foods.functions";
import { brandedLabel, type BrandedFood } from "@/lib/branded-foods";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Trash2, Plus, Check, ChevronsUpDown, Repeat, Pencil, X, ArrowUp, ArrowDown, Link2, Unlink, Copy, SlidersHorizontal, Undo2, Bold, Underline } from "lucide-react";
import { PolarAngleAxis, RadialBar, RadialBarChart } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { emptyMacros, fmt, macrosFor, sortByRecent, sumMacros, type Macros } from "@/lib/nutrition";
import { InsertSnackSubstitution, SaveMealAsSnack } from "@/components/SnackOptions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { computeAdjustment, equivalentByDominantMacro, ringStatus, type AdjustItem, type AdjustMode, type AdjustRule } from "@/lib/diet-adjust";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { groupClasses, orderByGroup } from "@/lib/food-groups";
import { wrapSelection } from "@/lib/rich-text";
import { RichTextView } from "@/components/RichText";
import { prescribedVariation, snackVariations, type SnackCustomItem, type SnackItem } from "@/lib/snack-options";

type Food = { id: string; name: string; kcal: number; carbs: number; protein: number; fat: number; fiber: number };
type Targets = { kcal: number | null; carbs: number | null; protein: number | null; fat: number | null; fiber: number | null };

const r = (v: number) => Math.round(v * 10) / 10;

export function DietMealsEditor({ dietId, targets, weightKg, savedToken = 0, onDirtyChange }: { dietId: string; targets: Targets; weightKg?: number | null; savedToken?: number; onDirtyChange?: (dirty: boolean) => void }) {
  const qc = useQueryClient();
  const key = ["diet-meals", dietId];
  const { data: foodsRaw = [] } = useQuery({
    queryKey: ["foods-all"],
    queryFn: async () => {
      return (await fetchAllFoods()) as Food[];
    },
  });
  const { data: recent = [] } = useQuery({
    queryKey: ["foods-recent"],
    queryFn: async () => {
      const { data, error } = await supabase.from("meal_items").select("food_id").order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      return data.map((x) => x.food_id);
    },
  });
  const foods = useMemo(() => sortByRecent(foodsRaw, recent), [foodsRaw, recent]);
  const { data: mealsData } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("meals")
        .select("id,name,notes,time_of_day,position,parent_meal_id,meal_items(id,grams,position,food_id,notes,group_key,foods(id,name,kcal,carbs,protein,fat,fiber)),meal_snack_options(id,snack_id,variation_index,custom_items,snack_options(id,name,snack_option_items(food_id,grams,foods(id,name,kcal,carbs,protein,fat,fiber))))")
        .eq("diet_id", dietId)
        .order("position");
      if (error) throw error;
      return data;
    },
  });
  const meals = useMemo(() => mealsData ?? [], [mealsData]);
  // Histórico de desfazer: cada mudança nos dados da dieta empilha o estado anterior.
  const history = useRef<NonNullable<typeof mealsData>[]>([]);
  const prev = useRef<typeof mealsData>(undefined);
  const restoring = useRef(false);
  const baseline = useRef(0);
  const [histLen, setHistLen] = useState(0);
  const [undoing, setUndoing] = useState(false);
  useEffect(() => {
    if (!mealsData) return;
    if (prev.current && prev.current !== mealsData && !restoring.current) {
      history.current = [...history.current, prev.current].slice(-40);
      setHistLen(history.current.length);
    }
    restoring.current = false;
    prev.current = mealsData;
  }, [mealsData]);
  useEffect(() => { baseline.current = history.current.length; setHistLen((n) => n); onDirtyChange?.(false); }, [savedToken]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onDirtyChange?.(histLen !== baseline.current); }, [histLen]); // eslint-disable-line react-hooks/exhaustive-deps
  const undo = useCallback(async () => {
    const snap = history.current[history.current.length - 1];
    if (!snap || undoing) return;
    setUndoing(true);
    try {
      const current = prev.current ?? [];
      const curIds = current.map((m) => m.id);
      const snapIds = new Set(snap.map((m) => m.id));
      const chk = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); };
      if (curIds.length) {
        chk(await supabase.from("meal_items").delete().in("meal_id", curIds));
        chk(await supabase.from("meal_snack_options").delete().in("meal_id", curIds));
      }
      const extra = current.filter((m) => !snapIds.has(m.id));
      const extraKids = extra.filter((m) => m.parent_meal_id).map((m) => m.id);
      const extraMains = extra.filter((m) => !m.parent_meal_id).map((m) => m.id);
      if (extraKids.length) chk(await supabase.from("meals").delete().in("id", extraKids));
      if (extraMains.length) chk(await supabase.from("meals").delete().in("id", extraMains));
      const row = (m: (typeof snap)[number]) => ({ id: m.id, diet_id: dietId, name: m.name, notes: m.notes, time_of_day: m.time_of_day, position: m.position, parent_meal_id: m.parent_meal_id });
      const mainsRows = snap.filter((m) => !m.parent_meal_id).map(row);
      const kidRows = snap.filter((m) => m.parent_meal_id).map(row);
      if (mainsRows.length) chk(await supabase.from("meals").upsert(mainsRows));
      if (kidRows.length) chk(await supabase.from("meals").upsert(kidRows));
      const items = snap.flatMap((m) => (m.meal_items ?? []).map((i) => ({ id: i.id, meal_id: m.id, food_id: i.food_id, grams: Number(i.grams), position: i.position, notes: i.notes, group_key: i.group_key })));
      if (items.length) chk(await supabase.from("meal_items").insert(items));
      const links = snap.flatMap((m) => (m.meal_snack_options ?? []).map((l) => ({ id: l.id, meal_id: m.id, snack_id: l.snack_id, variation_index: l.variation_index, custom_items: l.custom_items ?? null })));
      if (links.length) chk(await supabase.from("meal_snack_options").insert(links));
      history.current = history.current.slice(0, -1);
      if (baseline.current > history.current.length) baseline.current = history.current.length;
      setHistLen(history.current.length);
      restoring.current = true;
      toast.success("Alteração desfeita");
      await qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      toast.error(`Não foi possível desfazer: ${(e as Error).message}`);
    } finally { setUndoing(false); }
  }, [undoing, dietId, qc]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault(); undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo]);
  const [mealName, setMealName] = useState("");
  const [mealTime, setMealTime] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ["foods-recent"] }); };

  type Meal = (typeof meals)[number];
  const mealMacros = (m: Meal): Macros => sumMacros((m.meal_items ?? []).filter((i) => i.foods).map((i) => macrosFor(i.foods!, Number(i.grams))));
  const mains = meals.filter((m) => !m.parent_meal_id);
  const total = mains.length ? sumMacros(mains.map(mealMacros)) : emptyMacros();

  async function addMeal(name: string, time: string | null, parent: string | null) {
    const { error } = await supabase.from("meals").insert({ diet_id: dietId, name, time_of_day: time, position: meals.length, parent_meal_id: parent });
    if (error) { toast.error(error.message); return false; }
    refresh(); return true;
  }
  async function delMeal(id: string) {
    const ids = [id, ...meals.filter((m) => m.parent_meal_id === id).map((m) => m.id)];
    const { error: e1 } = await supabase.from("meal_items").delete().in("meal_id", ids);
    if (e1) { toast.error(e1.message); return; }
    const { error } = await supabase.from("meals").delete().in("id", ids);
    if (error) { toast.error(error.message); return; }
    refresh();
  }
  async function removeSnackOption(id: string) {
    const { error } = await supabase.from("meal_snack_options").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Opção de lanche removida");
    refresh();
  }
  async function duplicateMeal(m: Meal) {
    const { data, error } = await supabase.from("meals").insert({ diet_id: dietId, name: `${m.name} (cópia)`, time_of_day: m.time_of_day, notes: m.notes, position: meals.length, parent_meal_id: null }).select("id").single();
    if (error || !data) { toast.error(error?.message ?? "Erro ao duplicar"); return; }
    const rows = (m.meal_items ?? []).map((i) => ({ meal_id: data.id, food_id: i.food_id, grams: Number(i.grams), position: i.position, notes: i.notes, group_key: i.group_key }));
    if (rows.length) {
      const { error: e2 } = await supabase.from("meal_items").insert(rows);
      if (e2) { toast.error(e2.message); return; }
    }
    toast.success("Refeição duplicada — ajuste nome e horário"); refresh();
  }
  const adjustItems = mains.flatMap((m) => (m.meal_items ?? []).filter((i) => i.foods).map((i) => ({ id: i.id, grams: Number(i.grams), name: i.foods!.name, kcal: i.foods!.kcal, carbs: i.foods!.carbs, protein: i.foods!.protein, fat: i.foods!.fat })));
  // Troca o conteúdo (alimentos, observações e substituições) entre duas refeições, mantendo nomes e horários.
  async function swapContent(a: Meal, b: Meal) {
    const aItems = (a.meal_items ?? []).map((i) => i.id);
    const bItems = (b.meal_items ?? []).map((i) => i.id);
    const aSubs = meals.filter((m) => m.parent_meal_id === a.id).map((m) => m.id);
    const bSubs = meals.filter((m) => m.parent_meal_id === b.id).map((m) => m.id);
    const ops = [
      aItems.length ? supabase.from("meal_items").update({ meal_id: b.id }).in("id", aItems) : null,
      bItems.length ? supabase.from("meal_items").update({ meal_id: a.id }).in("id", bItems) : null,
      aSubs.length ? supabase.from("meals").update({ parent_meal_id: b.id }).in("id", aSubs) : null,
      bSubs.length ? supabase.from("meals").update({ parent_meal_id: a.id }).in("id", bSubs) : null,
      supabase.from("meals").update({ notes: b.notes }).eq("id", a.id),
      supabase.from("meals").update({ notes: a.notes }).eq("id", b.id),
    ].filter(Boolean);
    const res = await Promise.all(ops);
    const err = res.find((r) => r && r.error);
    if (err?.error) toast.error(err.error.message); else toast.success("Conteúdo das refeições trocado");
    refresh();
  }

  return (
    <div className="mt-4 space-y-6">
      <div className="flex items-center justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" disabled={histLen === 0 || undoing} onClick={undo} title="Desfazer última alteração (Ctrl + Z)">
          <Undo2 className="h-4 w-4" /> {undoing ? "Desfazendo…" : `Desfazer${histLen ? ` (${histLen})` : ""}`}
        </Button>
      </div>
      <MacroRings total={total} targets={targets} weightKg={weightKg ?? null} />
      <QuickAdjust items={adjustItems} onApplied={refresh} />
      {mains.map((m, idx) => {
        const subs = meals.filter((s) => s.parent_meal_id === m.id);
        const snackLinks = m.meal_snack_options ?? [];
        const base = mealMacros(m);
        return (
          <div key={m.id} className="space-y-3 rounded-lg border p-4">
            <div className="flex flex-wrap justify-end gap-1">
              <Button type="button" size="sm" variant="ghost" onClick={() => duplicateMeal(m)} title="Criar cópia desta refeição para outro horário">
                <Copy className="h-4 w-4" /> Duplicar
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={idx === 0} onClick={() => swapContent(m, mains[idx - 1]!)} title="Trocar conteúdo com a refeição anterior">
                <ArrowUp className="h-4 w-4" /> Subir conteúdo
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={idx === mains.length - 1} onClick={() => swapContent(m, mains[idx + 1]!)} title="Trocar conteúdo com a próxima refeição">
                <ArrowDown className="h-4 w-4" /> Descer conteúdo
              </Button>
            </div>
            <Tabs defaultValue="main">
              <TabsList className="h-auto flex-wrap">
                <TabsTrigger value="main">Refeição principal</TabsTrigger>
                <TabsTrigger value="subs">Substituições ({subs.length + snackLinks.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="main" className="space-y-3">
                <MealCard key={`${m.id}-${(m.meal_items ?? []).length}-${m.notes ?? ""}`} meal={m} macros={base} foods={foods} onDelete={() => delMeal(m.id)} onChange={refresh} />
              </TabsContent>
              <TabsContent value="subs" className="space-y-3">
                {subs.map((s, i) => {
                  const sm = mealMacros(s);
                  const diff = sm.kcal - base.kcal;
                  return (
                    <div key={s.id} className="ml-4 border-l-2 border-accent pl-4">
                      <MealCard meal={s} macros={sm} foods={foods} onDelete={() => delMeal(s.id)} onChange={refresh}
                        title={`Opção de substituição ${i + 1}`}
                        note={`${diff >= 0 ? "+" : ""}${fmt(diff)} kcal · C ${fmt(sm.carbs - base.carbs, 1)} · P ${fmt(sm.protein - base.protein, 1)} · G ${fmt(sm.fat - base.fat, 1)} em relação à principal`}
                        warn={base.kcal > 0 && Math.abs(diff) / base.kcal > 0.1} />
                    </div>
                  );
                })}
                {snackLinks.map((link) => (
                  <SnackLinkEditor key={`${link.id}-${JSON.stringify(link.custom_items ?? null)}`} link={link as unknown as SnackLinkRow} mealKcal={base.kcal} onRemove={() => removeSnackOption(link.id)} onChange={refresh} />
                ))}
                {subs.length === 0 && snackLinks.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma substituição.</p>}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => addMeal(`${m.name} (substituição)`, m.time_of_day, m.id)}>
                    <Repeat className="h-4 w-4" /> Adicionar refeição de substituição
                  </Button>
                  <InsertSnackSubstitution
                    parentMealId={m.id}
                    mealName={m.name}
                    mealKcal={base.kcal}
                    linkedSnackIds={snackLinks.map((link) => link.snack_options?.id).filter((id): id is string => Boolean(id))}
                    onChange={refresh}
                  />
                </div>
              </TabsContent>
            </Tabs>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Input className="min-w-0 flex-1" placeholder="Nova refeição (ex.: Café da manhã)" value={mealName} onChange={(e) => setMealName(e.target.value)} />
        <Input className="w-28" type="time" value={mealTime} onChange={(e) => setMealTime(e.target.value)} />
        <Button type="button" variant="secondary" onClick={async () => {
          if (!mealName.trim()) { toast.error("Informe o nome da refeição"); return; }
          if (await addMeal(mealName.trim(), mealTime || null, null)) { setMealName(""); setMealTime(""); }
        }}>Adicionar refeição</Button>
      </div>
    </div>
  );
}

function MealCard({ meal, macros, foods, onDelete, onChange, title, note, warn }: {
  meal: { id: string; name: string; notes: string | null; time_of_day: string | null; meal_items: { id: string; grams: number; position: number; food_id: string; notes: string | null; group_key: string | null; foods: Food | null }[] };
  macros: Macros; foods: Food[]; onDelete: () => void; onChange: () => void; title?: string; note?: string; warn?: boolean;
}) {
  const [food, setFood] = useState("");
  const [grams, setGrams] = useState("");
  const items = orderByGroup(meal.meal_items ?? []);
  const colors = groupClasses(items);
  const [picked, setPicked] = useState<string[]>([]);
  async function groupPicked() {
    if (picked.length < 2) { toast.error("Selecione 2 ou mais alimentos"); return; }
    const { error } = await supabase.from("meal_items").update({ group_key: crypto.randomUUID() }).in("id", picked);
    if (error) { toast.error(error.message); return; }
    setPicked([]); onChange();
  }
  async function ungroup(key: string) {
    const { error } = await supabase.from("meal_items").update({ group_key: null }).eq("meal_id", meal.id).eq("group_key", key);
    if (error) { toast.error(error.message); return; }
    onChange();
  }

  async function addItem() {
    if (!food || !Number(grams)) { toast.error("Escolha o alimento e a gramagem"); return; }
    const { error } = await supabase.from("meal_items").insert({ meal_id: meal.id, food_id: food, grams: Number(grams), position: items.length });
    if (error) { toast.error(error.message); return; }
    setFood(""); setGrams(""); onChange();
  }
  async function delItem(id: string) {
    const { error } = await supabase.from("meal_items").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    onChange();
  }
  const [editing, setEditing] = useState<string | null>(null);
  const [eFood, setEFood] = useState("");
  const [eGrams, setEGrams] = useState("");
  const [eNotes, setENotes] = useState("");
  function startEdit(it: { id: string; grams: number; food_id: string; notes: string | null }) {
    setEditing(it.id); setEFood(it.food_id); setEGrams(String(Number(it.grams))); setENotes(it.notes ?? "");
  }
  async function saveItem(id: string) {
    if (!eFood || !Number(eGrams)) { toast.error("Escolha o alimento e a gramagem"); return; }
    const { error } = await supabase.from("meal_items").update({ food_id: eFood, grams: Number(eGrams), notes: eNotes.trim() || null }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    setEditing(null); onChange();
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div>
          {title && <p className="text-xs font-semibold uppercase tracking-wide text-accent">{title}</p>}
          <MealName meal={meal} onSaved={onChange} />
          <p className="text-xs text-muted-foreground">{fmt(macros.kcal)} kcal · C {fmt(macros.carbs, 1)} · P {fmt(macros.protein, 1)} · G {fmt(macros.fat, 1)} · F {fmt(macros.fiber, 1)}</p>
          {note && <p className={cn("text-xs", warn ? "text-destructive" : "text-muted-foreground")}>{note}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <SaveMealAsSnack mealName={meal.name} items={items.filter((i) => i.foods).map((i) => ({ food_id: i.food_id, grams: Number(i.grams), name: i.foods!.name }))} />
          <Button size="icon" variant="ghost" onClick={onDelete} aria-label="Excluir refeição"><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
      <MealNotes mealId={meal.id} value={meal.notes} onSaved={onChange} />
      <ul className="mt-2 space-y-1 text-sm">
        {items.map((it) => editing === it.id ? (
          <li key={it.id} className="space-y-2 rounded-md border bg-muted/40 p-2">
            <div className="flex flex-wrap gap-2">
              <div className="min-w-0 flex-1"><FoodPicker foods={foods} value={eFood} onChange={setEFood} /></div>
              <Input className="w-24" type="number" placeholder="g" value={eGrams} onChange={(e) => setEGrams(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveItem(it.id); } }} />
            </div>
            <Textarea placeholder="Observação (opcional)" value={eNotes} onChange={(e) => setENotes(e.target.value)} rows={2} />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditing(null)}><X className="h-4 w-4" /> Cancelar</Button>
              <Button size="sm" onClick={() => saveItem(it.id)}><Check className="h-4 w-4" /> Salvar</Button>
            </div>
          </li>
        ) : (
          <li key={it.id} className={cn("flex items-center justify-between gap-2", it.group_key && cn("border-l-4 bg-muted/40 pl-2", colors.get(it.group_key)))}>
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-[var(--accent)]" aria-label={`Selecionar ${it.foods?.name ?? "alimento"} para agrupar`} checked={picked.includes(it.id)} onChange={(e) => setPicked((p) => e.target.checked ? [...p, it.id] : p.filter((x) => x !== it.id))} />
            <div className="min-w-0 flex-1">
              <span>{it.foods?.name} — <InlineGrams id={it.id} grams={Number(it.grams)} onSaved={onChange} /> <span className="text-muted-foreground">({r(((it.foods?.kcal ?? 0) * Number(it.grams)) / 100)} kcal)</span></span>
              {it.notes && <p className="text-xs italic text-muted-foreground">Obs.: {it.notes}</p>}
            </div>
            <div className="flex shrink-0">
              {it.group_key && <Button size="icon" variant="ghost" onClick={() => ungroup(it.group_key!)} aria-label="Desconectar grupo" title="Desconectar grupo"><Unlink className="h-4 w-4" /></Button>}
              {it.foods && <FoodReplacementDialog item={it as typeof it & { foods: Food }} foods={foods} onApplied={onChange} />}
              <Button size="icon" variant="ghost" onClick={() => startEdit(it)} aria-label="Editar alimento"><Pencil className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" onClick={() => delItem(it.id)} aria-label="Remover alimento"><Trash2 className="h-4 w-4" /></Button>
            </div>
          </li>
        ))}
        {items.length === 0 && <li className="text-muted-foreground">Nenhum alimento.</li>}
      </ul>
      {picked.length > 0 && (
        <div className="mt-2 flex items-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={groupPicked}><Link2 className="h-4 w-4" /> Agrupar/Conectar alimentos ({picked.length})</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setPicked([])}>Limpar seleção</Button>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <div className="min-w-0 flex-1"><FoodPicker foods={foods} value={food} onChange={setFood} /></div>
        <Input className="w-24" type="number" placeholder="g" value={grams} onChange={(e) => setGrams(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addItem(); } }} />
        <Button type="button" onClick={addItem} aria-label="Adicionar alimento"><Plus className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

const equivalenceLabels = { carbs: "carboidratos", protein: "proteínas", fat: "gorduras" } as const;

function FoodMacroPreview({ title, food, grams, macros }: { title: string; food: Food; grams: number; macros: Macros }) {
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <p className="mt-1 font-medium">{food.name}</p>
      <p className="text-sm text-muted-foreground">{fmt(grams, 1)} g</p>
      <p className="mt-2 text-sm"><strong>{fmt(macros.kcal)} kcal</strong> · C {fmt(macros.carbs, 1)} g · P {fmt(macros.protein, 1)} g · G {fmt(macros.fat, 1)} g</p>
    </div>
  );
}

function FoodReplacementDialog({ item, foods, onApplied }: {
  item: { id: string; food_id: string; grams: number; foods: Food };
  foods: Food[];
  onApplied: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [grams, setGrams] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = foods.find((f) => f.id === selectedId) ?? null;
  const originalGrams = Number(item.grams);
  const originalMacros = macrosFor(item.foods, originalGrams);
  const equivalence = selected ? equivalentByDominantMacro(item.foods, originalGrams, selected) : null;
  const numericGrams = Number(grams.replace(",", "."));
  const replacementMacros = selected && numericGrams > 0 ? macrosFor(selected, numericGrams) : null;

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) { setSelectedId(""); setGrams(""); }
  }
  function choose(id: string) {
    setSelectedId(id);
    const food = foods.find((f) => f.id === id);
    const result = food ? equivalentByDominantMacro(item.foods, originalGrams, food) : null;
    setGrams(result ? String(result.grams).replace(".", ",") : "");
  }
  async function apply() {
    if (!selected || !(numericGrams > 0)) { toast.error("Escolha o substituto e informe uma gramagem válida"); return; }
    if (selected.id === item.food_id) { toast.error("Escolha um alimento diferente do original"); return; }
    setSaving(true);
    const { error } = await supabase.from("meal_items").update({ food_id: selected.id, grams: numericGrams }).eq("id", item.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${item.foods.name} substituído por ${selected.name}`);
    setOpen(false);
    onApplied();
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="ghost" className="h-9 px-2" aria-label={`Substituir ${item.foods.name}`} title="Substituir alimento">
          <Repeat className="h-4 w-4" /><span className="hidden sm:inline">Substituir</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Substituir alimento</DialogTitle>
          <DialogDescription>A gramagem sugerida mantém o macronutriente predominante do alimento original. Você pode ajustá-la antes de aplicar.</DialogDescription>
        </DialogHeader>
        <FoodMacroPreview title="Alimento original" food={item.foods} grams={originalGrams} macros={originalMacros} />
        <div className="space-y-2">
          <label className="text-sm font-medium">Novo alimento</label>
          <FoodPicker foods={foods} value={selectedId} onChange={choose} />
        </div>
        {selected && (
          <div className="space-y-3 rounded-lg border p-3">
            {equivalence
              ? <p className="text-sm text-muted-foreground">Equivalência calculada por <strong className="text-foreground">{equivalenceLabels[equivalence.macro]}</strong>.</p>
              : <p className="text-sm text-destructive">Não foi possível calcular: o substituto não contém o macronutriente predominante do original. Informe a gramagem manualmente.</p>}
            <div className="flex items-end gap-2">
              <div className="space-y-1">
                <label htmlFor={`substituir-gramas-${item.id}`} className="text-sm font-medium">Quantidade sugerida</label>
                <Input id={`substituir-gramas-${item.id}`} className="w-32 text-right" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} />
              </div>
              <span className="pb-2 text-sm text-muted-foreground">gramas</span>
            </div>
            {replacementMacros && <FoodMacroPreview title="Substituto calculado" food={selected} grams={numericGrams} macros={replacementMacros} />}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button type="button" disabled={saving || !selected || !(numericGrams > 0)} onClick={apply}><Check className="h-4 w-4" />{saving ? "Aplicando…" : "Aplicar substituição"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MealNotes({ mealId, value, onSaved }: { mealId: string; value: string | null; onSaved: () => void }) {
  const [text, setText] = useState(value ?? "");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setText(value ?? ""); setDirty(false); }, [value]);

  async function save() {
    if (!dirty) return;
    const next = text.trim() || null;
    setDirty(false);
    setSaving(true);
    const { error } = await supabase.from("meals").update({ notes: next }).eq("id", mealId);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    onSaved();
  }

  const ref = useRef<HTMLTextAreaElement>(null);
  function mark(m: "**" | "__") {
    const el = ref.current; if (!el) return;
    const r = wrapSelection(text, el.selectionStart, el.selectionEnd, m);
    setText(r.text); setDirty(true);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.start, r.end); });
  }
  return (
    <div className="mt-2">
      <label htmlFor={`notas-${mealId}`} className="text-xs font-medium text-muted-foreground">Observações</label>
      <div className="mt-1 rounded-md border">
        <div className="flex gap-1 border-b bg-muted/40 p-1">
          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" title="Negrito (Ctrl + B)" aria-label="Negrito" onMouseDown={(e) => e.preventDefault()} onClick={() => mark("**")}><Bold className="h-4 w-4" /></Button>
          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" title="Sublinhado (Ctrl + U)" aria-label="Sublinhado" onMouseDown={(e) => e.preventDefault()} onClick={() => mark("__")}><Underline className="h-4 w-4" /></Button>
        </div>
        <Textarea
          ref={ref}
          id={`notas-${mealId}`}
          className="rounded-none border-0 focus-visible:ring-0"
          rows={2}
          placeholder="Orientações desta refeição (opcional)"
          value={text}
          onChange={(e) => { setText(e.target.value); setDirty(true); }}
          onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && (e.key === "b" || e.key === "u")) { e.preventDefault(); mark(e.key === "b" ? "**" : "__"); } }}
          onBlur={save}
        />
        {/(\*\*|__)/.test(text) && <div className="border-t bg-muted/20 p-2"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Como o paciente verá</p><RichTextView value={text} /></div>}
      </div>
      {saving && <p className="mt-1 text-xs text-muted-foreground">Salvando…</p>}
    </div>
  );
}

function FoodPicker({ foods, value, onChange }: { foods: Food[]; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const qc = useQueryClient();
  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 400); return () => clearTimeout(t); }, [search]);
  const selected = foods.find((f) => f.id === value);
  const { data: branded, isFetching } = useQuery({
    enabled: open && debounced.length >= 3,
    queryKey: ["off-search", debounced],
    staleTime: 5 * 60_000,
    queryFn: () => searchBrandedFoods({ data: { q: debounced } }),
  });
  async function importBranded(b: BrandedFood) {
    const name = brandedLabel(b);
    const existing = foods.find((f) => f.name.toLowerCase() === name.toLowerCase());
    if (existing) { onChange(existing.id); setOpen(false); return; }
    const { data: u } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("foods").insert({ name, kcal: b.kcal, carbs: b.carbs, protein: b.protein, fat: b.fat, fiber: b.fiber, created_by: u.user?.id ?? null }).select("id").single();
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["foods-all"] });
    toast.success("Produto adicionado ao dicionário");
    onChange(data.id); setOpen(false);
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" className="w-full justify-between font-normal">
          <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected?.name ?? "Digite ou escolha o alimento"}</span>
          <ChevronsUpDown className="h-4 w-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar alimento ou marca..." value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>{isFetching ? "Buscando marcas…" : "Nenhum alimento encontrado."}</CommandEmpty>
            <CommandGroup heading="Mais usados recentemente primeiro">
              {foods.map((f) => (
                <CommandItem key={f.id} value={`${f.name} ${f.id}`} onSelect={() => { onChange(f.id); setOpen(false); }}>
                  <Check className={cn("h-4 w-4", value === f.id ? "opacity-100" : "opacity-0")} />
                  <span className="flex-1">{f.name}</span>
                  <span className="text-xs text-muted-foreground">{fmt(f.kcal)} kcal</span>
                </CommandItem>
              ))}
            </CommandGroup>
            {(branded?.items.length ?? 0) > 0 && (
              <CommandGroup heading="Produtos de marca (Open Food Facts)">
                {branded!.items.map((b) => (
                  <CommandItem key={b.id} value={`${search} ${brandedLabel(b)} ${b.id}`} onSelect={() => importBranded(b)}>
                    <span className="rounded bg-accent/15 px-1 text-[10px] font-semibold uppercase text-accent">Marca</span>
                    <span className="flex-1">{brandedLabel(b)}</span>
                    <span className="text-xs text-muted-foreground">{fmt(b.kcal)} kcal</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const RINGS: { k: keyof Macros; label: string; unit: string }[] = [
  { k: "kcal", label: "Kcal", unit: "" }, { k: "carbs", label: "Carb", unit: "g" }, { k: "protein", label: "Prot", unit: "g" },
  { k: "fat", label: "Gord", unit: "g" }, { k: "fiber", label: "Fibras", unit: "g" },
];

function MacroRings({ total, targets, weightKg }: { total: Macros; targets: Targets; weightKg: number | null }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {RINGS.map(({ k, label, unit }) => {
        const target = Number(targets[k] ?? 0);
        const val = total[k];
        const pct = target ? (val / target) * 100 : 0;
        const over = target > 0 && val > target;
        const diff = target - val;
        const st = ringStatus(val, target);
        const fill = st === "over" ? "color-mix(in oklab, var(--destructive) 65%, transparent)" : st === "ok" ? "var(--primary)" : st === "near" ? "var(--accent)" : "var(--muted-foreground)";
        return (
          <div key={k} className="flex flex-col items-center rounded-lg border bg-background p-2">
            <div className="relative h-28 w-28">
              <RadialBarChart width={112} height={112} innerRadius={38} outerRadius={52} data={[{ v: Math.min(pct, 100) }]} startAngle={90} endAngle={-270}>
                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                <RadialBar dataKey="v" cornerRadius={8} fill={fill} background={{ fill: "var(--muted)" }} isAnimationActive={false} />
              </RadialBarChart>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-sm font-bold">{fmt(val)}{unit}</span>
                <span className="text-[10px] text-muted-foreground">/ {target ? `${fmt(target)}${unit}` : "—"}</span>
              </div>
            </div>
            <p className="text-sm font-medium">{label}</p>
            <p className={cn("text-xs", over ? "text-destructive" : "text-muted-foreground")}>
              {!target ? "Sem meta" : over ? `Excedeu ${fmt(-diff, 1)}${unit}` : `Faltam ${fmt(diff, 1)}${unit}`}
            </p>
            {(k === "carbs" || k === "protein" || k === "fat") && (
              <p className="text-xs font-medium text-foreground">
                {weightKg ? `${fmt(val / weightKg, 2)} g/kg` : "— g/kg"} · {total.kcal > 0 ? `${fmt((val * (k === "fat" ? 9 : 4) / total.kcal) * 100)}%` : "—%"} kcal
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function MealName({ meal, onSaved }: { meal: { id: string; name: string; time_of_day: string | null }; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(meal.name);
  const [time, setTime] = useState(meal.time_of_day ?? "");
  async function save() {
    if (!name.trim()) { toast.error("Informe o nome da refeição"); return; }
    const { error } = await supabase.from("meals").update({ name: name.trim(), time_of_day: time || null }).eq("id", meal.id);
    if (error) { toast.error(error.message); return; }
    setEdit(false); onSaved();
  }
  if (edit) return (
    <div className="flex items-center gap-2">
      <input className="h-8 rounded-md border bg-background px-2 text-sm" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEdit(false); }} />
      <input type="time" aria-label="Horário da refeição" className="h-8 rounded-md border bg-background px-2 text-sm" value={time} onChange={(e) => setTime(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
      <Button size="sm" onClick={save}>Salvar</Button>
      <Button size="sm" variant="ghost" onClick={() => { setName(meal.name); setEdit(false); }}>Cancelar</Button>
    </div>
  );
  return (
    <h4 className="flex items-center gap-1 font-semibold">
      {meal.name}{meal.time_of_day ? ` · ${meal.time_of_day}` : ""}
      <button type="button" className="text-xs font-normal text-muted-foreground underline hover:text-accent" onClick={() => { setName(meal.name); setTime(meal.time_of_day ?? ""); setEdit(true); }}>Editar nome/horário</button>
    </h4>
  );
}

function QuickAdjust({ items, onApplied }: { items: (AdjustItem & { name: string })[]; onApplied: () => void }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AdjustMode>("kcal");
  const [rule, setRule] = useState<AdjustRule>("carbs");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const n = Number(amount.replace(",", "."));
  const preview = n ? computeAdjustment(items, mode, n, rule) : null;
  const byId = new Map(items.map((i) => [i.id, i]));
  async function apply() {
    if (!preview?.length) return;
    setSaving(true);
    const res = await Promise.all(preview.map((c) => supabase.from("meal_items").update({ grams: c.after }).eq("id", c.id)));
    setSaving(false);
    const err = res.find((x) => x.error);
    if (err?.error) { toast.error(err.error.message); return; }
    toast.success(`${preview.length} alimento(s) ajustado(s)`); setAmount(""); setOpen(false); onApplied();
  }
  return (
    <div className="rounded-lg border bg-card">
      <button type="button" className="flex w-full items-center justify-between p-3 text-left text-sm font-semibold" onClick={() => setOpen(!open)}>
        <span className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-primary" /> Ajuste rápido da dieta</span>
        <span className="text-xs font-normal text-muted-foreground">{open ? "Fechar" : "Somar ou tirar kcal / macros"}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t p-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1"><label className="text-xs font-medium">Ajuste</label>
              <Input className="w-28" inputMode="decimal" placeholder="-200" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div className="space-y-1"><label className="text-xs font-medium">Em</label>
              <Select value={mode} onValueChange={(v) => setMode(v as AdjustMode)}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="kcal">Calorias (kcal)</SelectItem>
                  <SelectItem value="carbs">Carboidrato (g)</SelectItem>
                  <SelectItem value="protein">Proteína (g)</SelectItem>
                  <SelectItem value="fat">Gordura (g)</SelectItem>
                </SelectContent>
              </Select></div>
            {mode === "kcal" && (
              <div className="space-y-1"><label className="text-xs font-medium">Distribuição</label>
                <Select value={rule} onValueChange={(v) => setRule(v as AdjustRule)}>
                  <SelectTrigger className="w-60"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="carbs">Apenas fontes de carboidrato</SelectItem>
                    <SelectItem value="fat">Apenas fontes de gordura</SelectItem>
                    <SelectItem value="proportional">Proporcional em todos os alimentos</SelectItem>
                  </SelectContent>
                </Select></div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">Vale para as refeições principais; substituições não mudam. Use número negativo para tirar.</p>
          {n !== 0 && !Number.isNaN(n) && (preview === null
            ? <p className="text-sm text-destructive">Nenhum alimento da dieta corresponde a essa regra.</p>
            : preview.length === 0 ? <p className="text-sm text-muted-foreground">Ajuste pequeno demais para mudar as gramas.</p>
            : (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Prévia</p>
                <ul className="max-h-60 space-y-1 overflow-auto text-sm">
                  {preview.map((c) => (
                    <li key={c.id} className="flex justify-between gap-2">
                      <span className="truncate">{byId.get(c.id)?.name}</span>
                      <span className="shrink-0 tabular-nums">{c.before} g → <strong className={c.after > c.before ? "text-primary" : "text-accent"}>{c.after} g</strong></span>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <Button size="sm" onClick={apply} disabled={saving}><Check className="h-4 w-4" /> {saving ? "Aplicando..." : "Aplicar na dieta"}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setAmount("")}>Cancelar</Button>
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function InlineGrams({ id, grams, onSaved }: { id: string; grams: number; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState(String(grams));
  async function save() {
    const g = Number(val.replace(",", "."));
    if (!g || g === grams) { setEdit(false); setVal(String(grams)); return; }
    const { error } = await supabase.from("meal_items").update({ grams: g }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    setEdit(false); onSaved();
  }
  if (!edit) return (
    <button type="button" className="rounded px-1 font-semibold underline decoration-dotted underline-offset-2 hover:bg-muted" title="Clique para alterar as gramas" onClick={() => { setVal(String(grams)); setEdit(true); }}>{grams} g</button>
  );
  return (
    <Input autoFocus className="inline-block h-7 w-20 px-1 py-0 text-sm" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} onBlur={save}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } if (e.key === "Escape") { setEdit(false); setVal(String(grams)); } }} />
  );
}

type SnackLinkRow = {
  id: string; variation_index: number | null; custom_items: SnackCustomItem[] | null;
  snack_options: { id: string; name: string; snack_option_items: SnackItem[] } | null;
};

/** Opção de lanche vinculada: o treinador ajusta gramas e observações por alimento sem alterar a receita original. */
function SnackLinkEditor({ link, mealKcal, onRemove, onChange }: { link: SnackLinkRow; mealKcal: number; onRemove: () => void; onChange: () => void }) {
  const name = link.snack_options?.name ?? "Opção de lanche";
  const fromRecipe = (): SnackCustomItem[] => {
    const v = prescribedVariation(snackVariations(link.snack_options?.snack_option_items ?? []), link.variation_index ?? 0, mealKcal);
    return (v?.items ?? []).map((i) => ({ food_id: i.food.id, grams: i.grams, notes: null, foods: i.food }));
  };
  const customized = Array.isArray(link.custom_items) && link.custom_items.length > 0;
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(() => (customized ? link.custom_items! : fromRecipe()).map((i) => ({ ...i, g: String(i.grams), n: i.notes ?? "" })));
  const [saving, setSaving] = useState(false);
  const total = sumMacros(rows.map((r) => macrosFor(r.foods, Number(r.g.replace(",", ".")) || 0)));
  async function persist(items: SnackCustomItem[] | null) {
    setSaving(true);
    const { error } = await supabase.from("meal_snack_options").update({ custom_items: items as never }).eq("id", link.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(items ? "Opção de lanche ajustada" : "Receita original restaurada");
    setOpen(false); onChange();
  }
  function save() {
    const items = rows.map((r) => ({ food_id: r.food_id, grams: Math.round((Number(r.g.replace(",", ".")) || 0) * 10) / 10, notes: r.n.trim() || null, foods: r.foods }));
    if (items.some((i) => !(i.grams > 0))) { toast.error("Informe gramas maiores que zero para cada alimento"); return; }
    persist(items);
  }
  return (
    <div className="ml-4 space-y-2 rounded-lg border border-accent/30 bg-accent/5 p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-display text-sm font-semibold">{name} <span className="text-xs font-normal text-muted-foreground">· {fmt(total.kcal)} kcal</span>{customized && <span className="ml-1 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent-foreground">Ajustada</span>}</p>
          <p className="text-xs text-muted-foreground">Disponível somente em “Substituir refeição”, com modo de preparo.</p>
        </div>
        <div className="flex shrink-0">
          <Button type="button" size="icon" variant="ghost" aria-label={`Editar ${name}`} onClick={() => setOpen((v) => !v)}><Pencil className="h-4 w-4" /></Button>
          <Button type="button" size="icon" variant="ghost" aria-label={`Remover ${name}`} onClick={onRemove}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
      {open && (
        <div className="space-y-2">
          {rows.map((r, k) => (
            <div key={`${r.food_id}-${k}`} className="space-y-1 rounded-md border bg-background p-2">
              <div className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">{r.foods.name}</span>
                <Input className="h-8 w-20 text-right" inputMode="decimal" aria-label={`Gramas de ${r.foods.name}`} value={r.g} onChange={(e) => setRows((all) => all.map((x, j) => j === k ? { ...x, g: e.target.value } : x))} />
                <span className="text-xs text-muted-foreground">g</span>
              </div>
              <Input className="h-8 text-xs" placeholder="Observação do alimento (opcional)" aria-label={`Observação de ${r.foods.name}`} value={r.n} onChange={(e) => setRows((all) => all.map((x, j) => j === k ? { ...x, n: e.target.value } : x))} />
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Total: {fmt(total.kcal)} kcal · C {fmt(total.carbs, 1)} · P {fmt(total.protein, 1)} · G {fmt(total.fat, 1)} (refeição principal: {fmt(mealKcal)} kcal)</p>
          <div className="flex flex-wrap justify-end gap-2">
            {customized && <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => persist(null)}>Restaurar receita</Button>}
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="button" size="sm" disabled={saving} onClick={save}><Check className="h-4 w-4" /> Salvar ajustes</Button>
          </div>
        </div>
      )}
    </div>
  );
}
