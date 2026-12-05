import { fetchAllFoods } from "@/lib/foods-api";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmt } from "@/lib/nutrition";
import { toast } from "sonner";
import { Plus, Pencil } from "lucide-react";

export const Route = createFileRoute("/_authenticated/profissional/alimentos")({
  head: () => ({ meta: [{ title: "Dicionário de alimentos — Caio Correa" }, { name: "description", content: "Macros por 100g." }, { property: "og:title", content: "Dicionário de alimentos — Caio Correa" }, { property: "og:description", content: "Macros por 100g." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Foods,
});

export const foodsQuery = {
  queryKey: ["foods"],
  queryFn: async () => {
    return (await fetchAllFoods("*"));
  },
};

const emptyForm = { name: "", kcal: "", carbs: "", protein: "", fat: "", fiber: "" };

function Foods() {
  const { data: foods = [] } = useQuery(foodsQuery);
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editId, setEditId] = useState<string | null>(null);
  const list = foods.filter((f) => f.name.toLowerCase().includes(q.toLowerCase()));

  const set = (key: keyof typeof emptyForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSave() {
    if (!form.name.trim()) {
      toast.error("Informe o nome do alimento.");
      return;
    }
    setSaving(true);
    const { data: userData } = await supabase.auth.getUser();
    const values = {
      name: form.name.trim(),
      kcal: Number(form.kcal) || 0,
      carbs: Number(form.carbs) || 0,
      protein: Number(form.protein) || 0,
      fat: Number(form.fat) || 0,
      fiber: Number(form.fiber) || 0,
    };
    const { error } = editId
      ? await supabase.from("foods").update(values).eq("id", editId)
      : await supabase.from("foods").insert({ ...values, created_by: userData.user?.id ?? null });
    setSaving(false);
    if (error) {
      toast.error("Não foi possível salvar o alimento.");
      return;
    }
    toast.success(editId ? "Alimento atualizado." : "Alimento adicionado ao dicionário.");
    setEditId(null);
    setForm(emptyForm);
    setOpen(false);
    queryClient.invalidateQueries({ queryKey: ["foods"] });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-accent">Base de dados</p>
          <h1 className="text-3xl font-bold">Dicionário de alimentos</h1>
          <p className="text-sm text-muted-foreground">{foods.length} alimentos · valores por 100g</p>
        </div>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setEditId(null); setForm(emptyForm); } }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" />Adicionar alimento</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editId ? "Editar alimento" : "Novo alimento"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="food-name">Nome</Label>
                <Input id="food-name" placeholder="Ex.: Batata-doce cozida" value={form.name} onChange={set("name")} />
              </div>
              <p className="text-xs text-muted-foreground">Valores por 100g</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="food-kcal">Kcal</Label>
                  <Input id="food-kcal" type="number" min="0" step="0.1" value={form.kcal} onChange={set("kcal")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="food-carbs">Carb (g)</Label>
                  <Input id="food-carbs" type="number" min="0" step="0.1" value={form.carbs} onChange={set("carbs")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="food-protein">Prot (g)</Label>
                  <Input id="food-protein" type="number" min="0" step="0.1" value={form.protein} onChange={set("protein")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="food-fat">Gord (g)</Label>
                  <Input id="food-fat" type="number" min="0" step="0.1" value={form.fat} onChange={set("fat")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="food-fiber">Fibras (g)</Label>
                  <Input id="food-fiber" type="number" min="0" step="0.1" value={form.fiber} onChange={set("fiber")} />
                </div>
              </div>
              <Button onClick={handleSave} disabled={saving} className="w-full">
                {saving ? "Salvando..." : "Salvar alimento"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <Input placeholder="Buscar alimento..." value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      <div className="rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Alimento</TableHead><TableHead className="text-right">Kcal</TableHead><TableHead className="text-right">Carb (g)</TableHead>
              <TableHead className="text-right">Prot (g)</TableHead><TableHead className="text-right">Gord (g)</TableHead><TableHead className="text-right">Fibras (g)</TableHead><TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.slice(0, 300).map((f) => (
              <TableRow key={f.id}>
                <TableCell>{f.name}</TableCell>
                <TableCell className="text-right font-medium">{fmt(f.kcal, 1)}</TableCell>
                <TableCell className="text-right">{fmt(f.carbs, 1)}</TableCell>
                <TableCell className="text-right">{fmt(f.protein, 1)}</TableCell>
                <TableCell className="text-right">{fmt(f.fat, 1)}</TableCell>
                <TableCell className="text-right">{fmt(f.fiber, 1)}</TableCell>
                <TableCell className="w-10">
                  <Button size="icon" variant="ghost" aria-label="Editar alimento" onClick={() => { setEditId(f.id); setForm({ name: f.name, kcal: String(f.kcal), carbs: String(f.carbs), protein: String(f.protein), fat: String(f.fat), fiber: String(f.fiber) }); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {list.length > 300 && <p className="p-3 text-center text-sm text-muted-foreground">Mostrando 300 de {list.length} alimentos. Use a busca para encontrar outros.</p>}
      </div>
    </div>
  );
}
