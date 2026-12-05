import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { LogItem } from "@/lib/diary-log";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function RecipeContribution({ items, onSaved }: { patientId: string; items: LogItem[]; onSaved?: () => void }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [preparation, setPreparation] = useState("");
  const [saving, setSaving] = useState(false);
  const ingredients = items.filter((i) => UUID_RE.test(i.food_id) && !i.omitted && i.grams > 0);

  async function save() {
    if (!name.trim()) { toast.error("Dê um nome para o item ou receita"); return; }
    if (!ingredients.length) { toast.error("Adicione ao menos um alimento do dicionário"); return; }
    setSaving(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { toast.error("Entre novamente para registrar sua receita"); return; }
      const { data, error } = await supabase.from("snack_options").insert({
        name: name.trim(), category: "Minhas receitas", preparation: preparation.trim() || null,
        notes: "Cadastrada pelo paciente", created_by: auth.user.id,
      } as never).select("id").single();
      if (error || !data) { toast.error(error?.message ?? "Não foi possível registrar a receita"); return; }
      const rows = ingredients.map((item, position) => ({ snack_id: data.id, food_id: item.food_id, grams: item.grams, position }));
      const { error: itemsError } = await supabase.from("snack_option_items").insert(rows);
      if (itemsError) { toast.error(itemsError.message); return; }
      toast.success("Item/receita registrado");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["snack-options"] }),
        qc.invalidateQueries({ queryKey: ["diary-recipes"] }),
      ]);
      setOpen(false);
      setName("");
      setPreparation("");
      onSaved?.();
    } catch { toast.error("Não foi possível registrar a receita. Tente novamente."); }
    finally { setSaving(false); }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={!ingredients.length}>
          <BookOpen className="h-4 w-4" />Registrar item/receita
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Registrar item/receita</DialogTitle></DialogHeader>
        <div className="space-y-1.5"><Label>Nome</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Crepioca de frango" /></div>
        <div className="rounded-lg border p-3 text-sm">
          <p className="mb-2 font-medium">Ingredientes</p>
          <ul className="space-y-1">{ingredients.map((item, index) => <li key={`${item.food_id}-${index}`} className="flex justify-between gap-3"><span>{item.name}</span><span>{item.grams} g</span></li>)}</ul>
        </div>
        <div className="space-y-1.5"><Label>Modo de preparo (opcional)</Label><Textarea rows={4} value={preparation} onChange={(e) => setPreparation(e.target.value)} placeholder="Escreva um passo por linha" /></div>
        <Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Registrar</Button>
      </DialogContent>
    </Dialog>
  );
}
