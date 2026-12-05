import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { BookmarkPlus, Cookie, Download, Lightbulb } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fmt } from "@/lib/nutrition";
import { OptionsCarousel } from "@/components/OptionsCarousel";
import { closestVariation, parseSteps, snackVariationIndex, snackVariations, type SnackItem, type SnackVariation } from "@/lib/snack-options";

export type Snack = { id: string; name: string; category?: string | null; preparation: string | null; notes: string | null; snack_option_items: (SnackItem & { id: string; position: number })[] };

export const snacksQuery = {
  queryKey: ["snack-options"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("snack_options")
      .select("id,name,category,preparation,notes,snack_option_items(id,food_id,grams,position,foods(id,name,kcal,carbs,protein,fat,fiber))")
      .order("name");
    if (error) throw error;
    return data as unknown as Snack[];
  },
};

export function SnackVariationView({ snack, variation, highlight, compact }: { snack: Snack; variation: SnackVariation; highlight?: boolean; compact?: boolean }) {
  const m = variation.macros;
  const steps = parseSteps(snack.preparation);
  return (
    <div className={`rounded-xl border p-4 text-sm ${highlight ? "border-accent bg-accent/5" : "bg-card"}`}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-semibold">{variation.label}</p>
        <p className="font-display text-lg font-bold text-accent">{fmt(m.kcal)} kcal</p>
      </div>
      <p className="text-xs text-muted-foreground">C {fmt(m.carbs, 1)}g · P {fmt(m.protein, 1)}g · G {fmt(m.fat, 1)}g · F {fmt(m.fiber, 1)}g</p>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-accent">Ingredientes</p>
      <ul className="mt-1 divide-y">
        {variation.items.map((i) => (
          <li key={i.food.id} className="flex items-baseline justify-between gap-3 py-1.5">
            <span>{i.food.name}</span><span className="shrink-0 font-semibold">• {i.grams} g</span>
          </li>
        ))}
      </ul>
      {!compact && steps.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Modo de preparo</p>
          <ol className="mt-2 space-y-2">
            {steps.map((st, i) => (
              <li key={i} className="flex gap-3 rounded-lg bg-muted/50 p-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                <span className="pt-0.5">{st}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {!compact && snack.notes && (
        <div className="mt-3 flex gap-2 rounded-lg border border-accent/30 bg-accent/10 p-3">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p className="whitespace-pre-line">{snack.notes}</p>
        </div>
      )}
    </div>
  );
}

/** Profissional: vincula a receita às alternativas sem criar uma refeição filha na dieta. */
export function InsertSnackSubstitution({ parentMealId, mealName, mealKcal, linkedSnackIds, onChange }: {
  parentMealId: string;
  mealName: string;
  mealKcal: number;
  linkedSnackIds: string[];
  onChange: () => void;
}) {
  const { data: snacks = [] } = useQuery(snacksQuery);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const term = search.trim().toLocaleLowerCase("pt-BR");
  const filtered = snacks.filter((snack) => !term || `${snack.name} ${snack.category ?? ""}`.toLocaleLowerCase("pt-BR").includes(term));

  async function insert(snack: Snack, variation: SnackVariation) {
    const key = `${snack.id}:${variation.label}`;
    setSavingKey(key);
    const variationIndex = snackVariationIndex(snackVariations(snack.snack_option_items), variation);
    if (variationIndex < 0) {
      setSavingKey(null);
      toast.error("Não foi possível identificar a variação escolhida");
      return;
    }
    const { error } = await supabase.from("meal_snack_options").insert({
      meal_id: parentMealId,
      snack_id: snack.id,
      variation_index: variationIndex,
    });
    setSavingKey(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    setOpen(false);
    toast.success(`${snack.name} (${variation.label}) disponível em Substituir refeição`);
    onChange();
  }

  return (
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (value) setSearch(""); }}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline"><Cookie className="h-4 w-4" /> Inserir opção de lanche</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Inserir opção de lanche · {mealName} com {fmt(mealKcal)} kcal</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Escolha a receita e a variação. Ela ficará disponível apenas em “Substituir refeição”, com o modo de preparo preservado.</p>
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar lanche por nome ou categoria" aria-label="Buscar opção de lanche" />
        {snacks.length === 0 && <p className="text-sm text-muted-foreground">Nenhum lanche cadastrado na área Opções de lanches.</p>}
        {snacks.length > 0 && filtered.length === 0 && <p className="text-sm text-muted-foreground">Nenhum lanche encontrado para esta busca.</p>}
        <div className="space-y-4">
          {filtered.map((snack) => {
            const variations = snackVariations(snack.snack_option_items);
            const best = closestVariation(variations, mealKcal);
            return (
              <div key={snack.id} className="space-y-2 rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{snack.name}</p>
                  {snack.category && <p className="text-xs text-muted-foreground">{snack.category}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {variations.map((variation) => {
                    const key = `${snack.id}:${variation.label}`;
                    return (
                      <Button key={variation.label} type="button" size="sm" variant={variation === best ? "default" : "outline"} disabled={savingKey !== null || linkedSnackIds.includes(snack.id)} onClick={() => insert(snack, variation)}>
                        <Download className="h-3 w-3" /> {linkedSnackIds.includes(snack.id) ? "Já adicionado" : savingKey === key ? "Inserindo…" : `${variation.label} · ${fmt(variation.kcal)} kcal`}
                      </Button>
                    );
                  })}
                </div>
                {best && <p className="text-xs text-muted-foreground">Mais próxima desta refeição: {best.label}.</p>}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Profissional: salva a refeição atual como nova opção na aba Opções de lanches, sem sair da dieta. */
export function SaveMealAsSnack({ mealName, items }: { mealName: string; items: { food_id: string; grams: number; name: string }[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(mealName);
  const [preparation, setPreparation] = useState("");
  const [notes, setNotes] = useState("");
  const [grams, setGrams] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  function onOpen(o: boolean) {
    if (o) { setName(mealName); setPreparation(""); setNotes(""); setGrams(items.map((i) => String(i.grams))); }
    setOpen(o);
  }
  async function save() {
    if (!name.trim()) { toast.error("Informe o nome"); return; }
    const rows = items.map((i, idx) => ({ food_id: i.food_id, grams: Number(grams[idx]), position: idx })).filter((r) => r.grams > 0);
    if (!rows.length) { toast.error("Inclua ao menos um alimento com gramagem"); return; }
    setSaving(true);
    const { data, error } = await supabase.from("snack_options").insert({ name: name.trim(), preparation: preparation.trim() || null, notes: notes.trim() || null }).select("id").single();
    if (error) { setSaving(false); toast.error(error.message); return; }
    const { error: e2 } = await supabase.from("snack_option_items").insert(rows.map((r) => ({ ...r, snack_id: data.id })));
    setSaving(false);
    if (e2) { toast.error(e2.message); return; }
    toast.success("Refeição salva em Opções de lanches");
    qc.invalidateQueries({ queryKey: snacksQuery.queryKey });
    setOpen(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" disabled={!items.length}><BookmarkPlus className="h-4 w-4" /> Salvar refeição</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>Salvar em Opções de lanches</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label>Nome</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5">
            <Label>Ingredientes (porção base)</Label>
            {items.map((i, idx) => (
              <div key={idx} className="flex items-center gap-2 text-sm">
                <span className="flex-1">{i.name}</span>
                <Input className="w-24" type="number" value={grams[idx] ?? ""} onChange={(e) => setGrams((g) => g.map((v, j) => (j === idx ? e.target.value : v)))} />
                <span className="text-muted-foreground">g</span>
              </div>
            ))}
          </div>
          <div className="space-y-1.5"><Label>Modo de preparo</Label><Textarea rows={3} value={preparation} onChange={(e) => setPreparation(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Observações</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Salvando…" : "Salvar"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
