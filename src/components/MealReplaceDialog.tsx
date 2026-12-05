import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fmt, macrosFor, sumMacros, type Macros } from "@/lib/nutrition";
import { rescaleLoggedItem } from "@/lib/diary";
import { macroDiff, rankFoodIds } from "@/lib/meal-replace";
import type { Food, LogItem } from "@/lib/diary-log";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type Kind = "alimentos" | "salvas";
type Sort = "frequentes" | "recentes" | "favoritos";
type SavedMeal = { id: string; name: string; items: LogItem[] };
const FIELDS = "id,name,kcal,carbs,protein,fat,fiber";
const chip = (on: boolean) => "rounded-full border px-3 py-1 text-xs font-display transition " + (on ? "border-[#1D473B] bg-[#1D473B] text-white dark:border-[#F25830] dark:bg-[#F25830] dark:text-black" : "border-[#4e5e59] text-foreground dark:border-[#51322c]");
const signed = (n: number, d = 0) => `${n >= 0 ? "+" : ""}${fmt(n, d)}`;

/** "Substituir refeição": monta uma nova refeição a partir do dicionário ou de refeições salvas do paciente. */
export function MealReplaceDialog({ patientId, mealMacros, onSave, triggerClassName }: { patientId: string; mealMacros: Macros; onSave: (items: LogItem[]) => Promise<void>; triggerClassName?: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("alimentos");
  const [sort, setSort] = useState<Sort>("frequentes");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<LogItem[]>([]);
  const [pending, setPending] = useState<Food | null>(null);
  const [pendingGrams, setPendingGrams] = useState("100");
  const [naming, setNaming] = useState<string | null>(null);

  const { data: favorites = [] } = useQuery({
    enabled: open, queryKey: ["food-favorites", patientId],
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await db.from("food_favorites").select("food_id").eq("patient_id", patientId).order("created_at", { ascending: false });
      if (error) return [];
      return (data ?? []).map((r: { food_id: string }) => r.food_id);
    },
  });
  const { data: listed = [] } = useQuery({
    enabled: open && kind === "alimentos" && q.trim().length < 2,
    queryKey: ["replace-foods", patientId, sort, sort === "favoritos" ? favorites.join() : ""],
    queryFn: async (): Promise<Food[]> => {
      let ids: string[];
      if (sort === "favoritos") ids = favorites;
      else {
        const { data, error } = await db.from("daily_meal_logs").select("log_date,created_at,items").eq("patient_id", patientId).order("log_date", { ascending: false }).order("created_at", { ascending: false }).limit(90);
        if (error) throw error;
        ids = rankFoodIds(data ?? [], sort);
      }
      if (!ids.length) return [];
      const { data, error } = await supabase.from("foods").select(FIELDS).in("id", ids);
      if (error) throw error;
      return ids.map((id) => (data ?? []).find((f) => f.id === id)).filter((f): f is Food => !!f);
    },
  });
  const { data: found = [] } = useQuery({
    enabled: open && kind === "alimentos" && q.trim().length >= 2,
    queryKey: ["food-search", q],
    queryFn: async (): Promise<Food[]> => {
      const { data, error } = await supabase.from("foods").select(FIELDS).ilike("name", `%${q.trim()}%`).order("name").limit(30);
      if (error) throw error;
      return data as Food[];
    },
  });
  const { data: saved = [] } = useQuery({
    enabled: open, queryKey: ["saved-meals", patientId],
    queryFn: async (): Promise<SavedMeal[]> => {
      const { data, error } = await db.from("saved_meals").select("id,name,items").eq("patient_id", patientId).order("created_at", { ascending: false });
      if (error) return [];
      return data ?? [];
    },
  });
  const foods = q.trim().length >= 2 ? found : listed;
  const total = sumMacros(items);

  const toggleFavorite = async (food: Food) => {
    const on = favorites.includes(food.id);
    const { error } = on
      ? await db.from("food_favorites").delete().eq("patient_id", patientId).eq("food_id", food.id)
      : await db.from("food_favorites").insert({ patient_id: patientId, food_id: food.id });
    if (error) { toast.error("Não foi possível atualizar os favoritos"); return; }
    toast.success(on ? "Removido dos favoritos" : "Adicionado aos favoritos");
    qc.invalidateQueries({ queryKey: ["food-favorites", patientId] });
  };
  const addPending = () => {
    if (!pending) return;
    const g = Number(pendingGrams.replace(",", "."));
    if (!(g > 0)) { toast.error("Informe a quantidade em gramas"); return; }
    setItems((s) => [...s, { food_id: pending.id, name: pending.name, grams: g, ...macrosFor(pending, g) }]);
    setPending(null); setQ("");
  };
  const saveMeal = async () => {
    const name = (naming ?? "").trim();
    if (!name) { toast.error("Dê um nome para a refeição"); return; }
    const { error } = await db.from("saved_meals").insert({ patient_id: patientId, name, items });
    if (error) { toast.error("Não foi possível salvar a refeição"); return; }
    toast.success("Refeição salva");
    setNaming(null);
    qc.invalidateQueries({ queryKey: ["saved-meals", patientId] });
  };
  const removeSaved = async (id: string) => {
    const { error } = await db.from("saved_meals").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["saved-meals", patientId] });
  };
  const reset = () => { setKind("alimentos"); setSort("frequentes"); setQ(""); setItems([]); setPending(null); setNaming(null); };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset(); }}>
      <DialogTrigger asChild><button type="button" className={triggerClassName}>Substituir refeição</button></DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader className="flex-row items-center justify-between gap-2 space-y-0 pr-8">
          <DialogTitle>Substituir refeição</DialogTitle>
          {items.length > 0 && naming === null && <Button size="sm" variant="outline" onClick={() => setNaming("")}><Plus className="h-4 w-4" />Salvar refeição</Button>}
        </DialogHeader>
        {naming !== null && (
          <div className="flex items-center gap-2 rounded-lg border p-2">
            <Input autoFocus placeholder="Nome da refeição (ex.: Café rápido)" value={naming} maxLength={80} onChange={(e) => setNaming(e.target.value)} />
            <Button size="sm" onClick={saveMeal}>Salvar</Button>
            <Button size="icon" variant="ghost" aria-label="Cancelar" onClick={() => setNaming(null)}><X className="h-4 w-4" /></Button>
          </div>
        )}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder={kind === "salvas" ? "Buscar refeição salva" : "Buscar alimento"} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1">{(["alimentos", "salvas"] as Kind[]).map((k) => <button key={k} type="button" className={chip(kind === k)} onClick={() => { setKind(k); setPending(null); }}>{k === "alimentos" ? "Alimentos" : "Refeições salvas"}</button>)}</div>
          <span className="h-5 w-px bg-border" />
          <div className={"flex gap-1" + (kind === "salvas" ? " pointer-events-none opacity-40" : "")} aria-disabled={kind === "salvas"}>
            {(["frequentes", "recentes", "favoritos"] as Sort[]).map((s) => <button key={s} type="button" disabled={kind === "salvas"} className={chip(kind === "alimentos" && sort === s)} onClick={() => setSort(s)}>{s}</button>)}
          </div>
        </div>

        {pending ? (
          <div className="space-y-3 rounded-lg border p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-medium">{pending.name}</p><p className="text-xs text-muted-foreground">Por 100 g: {fmt(pending.kcal)} kcal · P {fmt(pending.protein, 1)} · C {fmt(pending.carbs, 1)} · G {fmt(pending.fat, 1)}</p></div>
              <button type="button" aria-label={favorites.includes(pending.id) ? "Remover dos favoritos" : "Adicionar aos favoritos"} onClick={() => toggleFavorite(pending)} className="flex items-center gap-1 text-xs text-[#1D473B] dark:text-[#F25830]">
                <Star className={"h-5 w-5 " + (favorites.includes(pending.id) ? "fill-current" : "")} />{favorites.includes(pending.id) ? "Favorito" : "Favoritar"}
              </button>
            </div>
            <div className="flex items-center gap-2"><Input className="w-24" inputMode="decimal" value={pendingGrams} onChange={(e) => setPendingGrams(e.target.value)} aria-label="Quantidade em gramas" /><span className="text-xs">g</span>
              {Number(pendingGrams.replace(",", ".")) > 0 && <span className="text-xs text-muted-foreground">{fmt(macrosFor(pending, Number(pendingGrams.replace(",", "."))).kcal)} kcal</span>}</div>
            <div className="flex gap-2"><Button size="sm" onClick={addPending}>Adicionar</Button><Button size="sm" variant="ghost" onClick={() => setPending(null)}>Voltar</Button></div>
          </div>
        ) : kind === "alimentos" ? (
          <ul className="max-h-72 divide-y overflow-y-auto">
            {foods.length === 0 && <li className="py-4 text-sm text-muted-foreground">{q.trim().length >= 2 ? "Nenhum alimento encontrado." : sort === "favoritos" ? "Você ainda não tem favoritos. Toque em um alimento e marque a estrela." : "Nenhum alimento registrado ainda. Use a busca."}</li>}
            {foods.map((f) => (
              <li key={f.id}><button type="button" className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-sm hover:bg-secondary" onClick={() => { setPending(f); setPendingGrams("100"); }}>
                <span className="flex items-center gap-1.5">{favorites.includes(f.id) && <Star className="h-3.5 w-3.5 fill-current text-[#1D473B] dark:text-[#F25830]" />}{f.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{fmt(f.kcal)} kcal/100g</span>
              </button></li>
            ))}
          </ul>
        ) : (
          <ul className="max-h-72 divide-y overflow-y-auto">
            {saved.filter((m) => m.name.toLowerCase().includes(q.trim().toLowerCase())).length === 0 && <li className="py-4 text-sm text-muted-foreground">Nenhuma refeição salva. Monte uma refeição e toque em "Salvar refeição".</li>}
            {saved.filter((m) => m.name.toLowerCase().includes(q.trim().toLowerCase())).map((m) => {
              const t = sumMacros(m.items ?? []); const d = macroDiff(t, mealMacros);
              return (
                <li key={m.id} className="flex items-center gap-2 py-2.5 text-sm">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { setItems((m.items ?? []).map((it) => ({ ...it }))); setKind("alimentos"); }}>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-muted-foreground">{(m.items ?? []).length} alimento(s)</p>
                  </button>
                  <div className="shrink-0 text-right text-xs">
                    <p className="font-semibold">{fmt(t.kcal)} kcal · P {fmt(t.protein, 1)} · C {fmt(t.carbs, 1)} · G {fmt(t.fat, 1)}</p>
                    <p className="text-muted-foreground">vs dieta: {signed(d.kcal)} kcal · P {signed(d.protein, 1)} · C {signed(d.carbs, 1)} · G {signed(d.fat, 1)}</p>
                  </div>
                  <Button size="icon" variant="ghost" aria-label={`Excluir ${m.name}`} onClick={() => removeSaved(m.id)}><Trash2 className="h-4 w-4" /></Button>
                </li>
              );
            })}
          </ul>
        )}

        {items.length > 0 && (
          <div className="space-y-1 rounded-lg border p-3 text-sm">
            <p className="font-display text-xs uppercase tracking-wide text-accent">Sua refeição</p>
            {items.map((it, k) => (
              <div key={`${it.food_id}-${k}`} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{it.name}</span>
                <Input className="h-8 w-16 text-center" inputMode="decimal" defaultValue={String(Math.round(it.grams))} aria-label={`Gramas de ${it.name}`}
                  onBlur={(e) => { const g = Number(e.target.value.replace(",", ".")); if (g > 0) setItems((s) => s.map((x, j) => j === k ? rescaleLoggedItem(x, g) : x)); }} />
                <span className="text-xs">g</span>
                <Button size="icon" variant="ghost" aria-label={`Remover ${it.name}`} onClick={() => setItems((s) => s.filter((_, j) => j !== k))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <p className="pt-1 text-xs text-muted-foreground">{fmt(total.kcal)} kcal · P {fmt(total.protein, 1)} · C {fmt(total.carbs, 1)} · G {fmt(total.fat, 1)} <span className="ml-1">({signed(total.kcal - mealMacros.kcal)} kcal vs dieta)</span></p>
          </div>
        )}
        <Button disabled={!items.length || !!pending} onClick={async () => { await onSave(items); setOpen(false); }}>Registrar refeição</Button>
      </DialogContent>
    </Dialog>
  );
}
