import { fetchAllFoods } from "@/lib/foods-api";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { fmt } from "@/lib/nutrition";
import { joinSteps, parseSteps, SNACK_CATEGORIES, snackVariations, type SnackFood } from "@/lib/snack-options";
import { snacksQuery, type Snack } from "@/components/SnackOptions";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/profissional/lanches")({
  head: () => ({ meta: [{ title: "Opções de lanches — Caio Correa" }, { name: "description", content: "Receitas de lanches com 3 variações calóricas." }, { property: "og:title", content: "Opções de lanches — Caio Correa" }, { property: "og:description", content: "Receitas de lanches com 3 variações calóricas." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Snacks,
});

type Row = { food: SnackFood; grams: string };

function Snacks() {
  const qc = useQueryClient();
  const { data: snacks = [] } = useQuery(snacksQuery);
  const { data: foods = [] } = useQuery({
    queryKey: ["foods-all"],
    queryFn: async () => {
      return (await fetchAllFoods()) as SnackFood[];
    },
  });
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [steps, setSteps] = useState<string[]>([""]);
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState<string>("Todos");
  const [q, setQ] = useState("");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [pick, setPick] = useState(false);
  const [saving, setSaving] = useState(false);

  function startNew() { setEditId(null); setName(""); setSteps([""]); setCategory(""); setNotes(""); setRows([]); setOpen(true); }
  function startEdit(s: Snack) {
    setEditId(s.id); setName(s.name); setSteps(parseSteps(s.preparation).length ? parseSteps(s.preparation) : [""]); setCategory(s.category ?? ""); setNotes(s.notes ?? "");
    setRows([...s.snack_option_items].sort((a, b) => a.position - b.position).filter((i) => i.foods).map((i) => ({ food: i.foods!, grams: String(Number(i.grams)) })));
    setOpen(true);
  }
  const term = q.trim().toLowerCase();
  const visible = snacks.filter((s) => (filter === "Todos" || (s.category ?? "Outros") === filter)
    && (!term || s.name.toLowerCase().includes(term) || s.snack_option_items.some((i) => i.foods?.name.toLowerCase().includes(term))));
  const moveStep = (i: number, d: number) => setSteps((st) => { const n = [...st]; const j = i + d; if (j < 0 || j >= n.length) return st; [n[i], n[j]] = [n[j]!, n[i]!]; return n; });
  const preview = snackVariations(rows.map((r) => ({ food_id: r.food.id, grams: Number(r.grams) || 0, foods: r.food })));

  async function save() {
    if (!name.trim()) { toast.error("Informe o nome do lanche"); return; }
    if (!rows.length || rows.some((r) => !Number(r.grams))) { toast.error("Adicione alimentos com gramagem"); return; }
    setSaving(true);
    const values = { name: name.trim(), category: category || null, preparation: joinSteps(steps), notes: notes.trim() || null };
    let id = editId;
    if (id) {
      const { error } = await supabase.from("snack_options").update(values as never).eq("id", id);
      if (error) { setSaving(false); toast.error(error.message); return; }
      await supabase.from("snack_option_items").delete().eq("snack_id", id);
    } else {
      const { data, error } = await supabase.from("snack_options").insert(values as never).select("id").single();
      if (error) { setSaving(false); toast.error(error.message); return; }
      id = data.id;
    }
    const { error } = await supabase.from("snack_option_items").insert(rows.map((r, i) => ({ snack_id: id!, food_id: r.food.id, grams: Number(r.grams), position: i })));
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Lanche salvo");
    setOpen(false);
    qc.invalidateQueries({ queryKey: snacksQuery.queryKey });
  }
  async function remove(s: Snack) {
    if (!confirm(`Excluir "${s.name}"?`)) return;
    const { error } = await supabase.from("snack_options").delete().eq("id", s.id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: snacksQuery.queryKey });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-accent">Receitas</p>
          <h1 className="text-3xl font-bold">Opções de lanches</h1>
          <p className="text-sm text-muted-foreground">Cada lanche gera 3 variações automáticas (base, +200 e +400 kcal). Você escolhe qual vai para o paciente na dieta.</p>
        </div>
        <Button onClick={startNew}><Plus className="h-4 w-4" /> Novo lanche</Button>
      </div>


      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Buscar por nome ou ingrediente..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {["Todos", ...SNACK_CATEGORIES].map((c) => (
          <Button key={c} size="sm" variant={filter === c ? "default" : "outline"} onClick={() => setFilter(c)}>{c}</Button>
        ))}
      </div>

      {snacks.length === 0 && <p className="rounded-xl border bg-card p-10 text-center text-muted-foreground">Nenhum lanche cadastrado ainda.</p>}
      {snacks.length > 0 && visible.length === 0 && <p className="rounded-xl border bg-card p-10 text-center text-muted-foreground">Nenhum lanche encontrado com esses filtros.</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((s) => {
          const vars = snackVariations(s.snack_option_items);
          const ingredients = s.snack_option_items.filter((i) => i.foods).sort((x, y) => x.position - y.position);
          return (
            <div key={s.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold leading-tight">{s.name}</h2>
                  {s.category && <Badge variant="secondary" className="mt-1">{s.category}</Badge>}
                </div>
                <div className="flex shrink-0">
                  <Button size="icon" variant="ghost" aria-label="Editar lanche" onClick={() => startEdit(s)}><Pencil className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Excluir lanche" onClick={() => remove(s)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
              <p className="line-clamp-2 text-xs text-muted-foreground">{ingredients.map((i) => i.foods!.name).join(" · ")}</p>
              <div className="mt-auto grid grid-cols-3 gap-2">
                {vars.map((v) => (
                  <div key={v.label} className="rounded-lg bg-muted/50 p-2 text-center">
                    <p className="text-[11px] text-muted-foreground">{v.label}</p>
                    <p className="font-display font-bold text-accent">{fmt(v.kcal)}</p>
                    <p className="text-[10px] text-muted-foreground">C{fmt(v.macros.carbs)} P{fmt(v.macros.protein)} G{fmt(v.macros.fat)}</p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editId ? "Editar lanche" : "Novo lanche"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Nome</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Batida de banana com whey" /></div>
            <div className="space-y-1.5"><Label>Categoria</Label>
              <div className="flex flex-wrap gap-2">{SNACK_CATEGORIES.map((c) => <Button key={c} type="button" size="sm" variant={category === c ? "default" : "outline"} onClick={() => setCategory(category === c ? "" : c)}>{c}</Button>)}</div>
            </div>
            <div className="space-y-2">
              <Label>Alimentos e quantidades</Label>
              {rows.map((r, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{r.food.name}</span>
                  <Input className="w-24" type="number" placeholder="g" value={r.grams} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, grams: e.target.value } : x)))} />
                  <Button size="icon" variant="ghost" aria-label="Remover alimento" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              <Popover open={pick} onOpenChange={setPick}>
                <PopoverTrigger asChild><Button type="button" variant="outline" size="sm"><Plus className="h-4 w-4" /> Adicionar alimento</Button></PopoverTrigger>
                <PopoverContent className="w-80 p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Buscar alimento..." />
                    <CommandList>
                      <CommandEmpty>Nenhum alimento encontrado.</CommandEmpty>
                      <CommandGroup>
                        {foods.map((f) => (
                          <CommandItem key={f.id} value={`${f.name} ${f.id}`} onSelect={() => { setRows((rs) => [...rs, { food: f, grams: "100" }]); setPick(false); }}>
                            <span className="flex-1">{f.name}</span><span className="text-xs text-muted-foreground">{fmt(f.kcal)} kcal</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2"><Label>Modo de preparo</Label>
              {steps.map((st, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                  <Textarea rows={1} className="min-h-9 flex-1" placeholder={`Passo ${i + 1}`} value={st} onChange={(e) => setSteps((s2) => s2.map((x, j) => (j === i ? e.target.value.replace(/\n/g, " ") : x)))} />
                  <Button size="icon" variant="ghost" aria-label="Subir passo" disabled={i === 0} onClick={() => moveStep(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Descer passo" disabled={i === steps.length - 1} onClick={() => moveStep(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Remover passo" onClick={() => setSteps((s2) => (s2.length > 1 ? s2.filter((_, j) => j !== i) : [""]))}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setSteps((s2) => [...s2, ""])}><Plus className="h-4 w-4" /> Adicionar passo</Button>
            </div>
            <div><Label>Observações (opcional)</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Armazenamento, dicas..." /></div>
            {preview.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-3">
                {preview.map((v) => (
                  <div key={v.label} className="rounded-lg border p-2 text-center text-sm">
                    <p className="font-semibold">{v.label}</p>
                    <p className="font-display text-lg font-bold text-accent">{fmt(v.kcal)} kcal</p>
                    <p className="text-xs text-muted-foreground">C {fmt(v.macros.carbs)} · P {fmt(v.macros.protein)} · G {fmt(v.macros.fat)}</p>
                    <ul className="mt-2 space-y-0.5 border-t pt-2 text-left text-xs">{v.items.map((it, k) => <li key={k} className="flex justify-between gap-1"><span className="truncate">{it.food.name}</span><b>{it.grams}g</b></li>)}</ul>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end"><Button onClick={save} disabled={saving}>{saving ? "Salvando…" : "Salvar lanche"}</Button></div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
