import { fetchAllFoods } from "@/lib/foods-api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fmt, macrosFor } from "@/lib/nutrition";
import { equivalentGrams, mainMacro } from "@/lib/food-tools";
import { useKeyboardViewport } from "@/hooks/use-keyboard-viewport";

type Food = { id: string; name: string; kcal: number; carbs: number; protein: number; fat: number; fiber: number };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const foodsQuery = { queryKey: ["foods"], queryFn: async () => (await fetchAllFoods("*")) as Food[] };

const box = "border-[#4e5e59] bg-[#fdfbf8] dark:border-[#51322c] dark:bg-[#2b2b2b]";
const muted = "text-[#4e5e59] dark:text-[#51322c]";
const accent = "text-[#1D473B] dark:text-[#F25830]";

/**
 * "Registro personalizado" picker used by Substituir (with a reference food: similar foods first,
 * equivalent grams) and by Adicionar alimento (no reference food). Picking confirms the quantity,
 * calls onPick and closes.
 */
export function SubstituteDialog({ food, grams = 100, onPick, triggerClassName, label = "Substituir", patientId, open: controlledOpen, onOpenChange }: {
  open?: boolean; onOpenChange?: (open: boolean) => void;
  food?: Food | null; grams?: number; onPick?: (food: Food, grams: number) => void; triggerClassName?: string; label?: React.ReactNode; patientId?: string;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const viewportStyle = useKeyboardViewport(open);
  const setOpen = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
    if (!next) { setQ(""); setPending(null); setSuggest(null); }
  };
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<{ f: Food; g: string } | null>(null);
  const [suggest, setSuggest] = useState<string | null>(null);
  const { data: foods = [] } = useQuery({ ...foodsQuery, enabled: open });
  const refKcal = food ? macrosFor(food, grams).kcal : 0;
  const macro = food ? mainMacro(food) : null;
  const term = q.trim().toLowerCase();
  const list = foods
    .filter((f) => Number(f.kcal) > 0 && (!food || f.id !== food.id))
    .filter((f) => (term ? f.name.toLowerCase().includes(term) : !macro || mainMacro(f) === macro))
    .sort((a, b) => (food && !term ? Math.abs(Number(a.kcal) - Number(food.kcal)) - Math.abs(Number(b.kcal) - Number(food.kcal)) : a.name.localeCompare(b.name)))
    .slice(0, 40);
  const defaultGrams = (f: Food) => (food ? Math.round(equivalentGrams(refKcal, Number(f.kcal))) : 100);

  async function sendSuggestion() {
    if (!patientId || !suggest?.trim()) { toast.error("Descreva o item ou receita"); return; }
    const { data: p } = await db.from("patients").select("professional_id").eq("id", patientId).single();
    const { error } = await db.from("recipe_suggestions").insert({ patient_id: patientId, professional_id: p?.professional_id, name: suggest.trim(), items: [] });
    if (error) { toast.error(error.message); return; }
    toast.success("Sugestão enviada ao seu nutricionista"); setSuggest(null);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setQ(""); setPending(null); setSuggest(null); } }}>
      <DialogTrigger asChild>{triggerClassName ? <button type="button" className={triggerClassName}>{label}</button> : <Button size="sm" variant="ghost" className="h-7 px-2 text-xs">{label}</Button>}</DialogTrigger>
      <DialogContent style={viewportStyle} className="max-h-[90dvh] overflow-y-auto overscroll-contain [&>button:last-child]:hidden" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center justify-between">
          <DialogTitle className="font-display text-xl font-medium">Registro personalizado</DialogTitle>
          <DialogClose aria-label="Fechar" className={muted}><X className="h-7 w-7" /></DialogClose>
        </div>
        <DialogDescription className="sr-only">{food ? `Substituir ${food.name}` : "Adicionar alimento"}</DialogDescription>
        <label className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 font-sans ${box} ${muted}`}>
          <Search className="h-5 w-5 shrink-0" />
          <input className={`min-w-0 w-full bg-transparent font-sans text-base outline-none placeholder:text-[#4e5e59] dark:placeholder:text-[#51322c] ${muted}`} placeholder="Buscar item/receita" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <p className={`font-display text-base ${accent}`}>{term ? "Resultados" : "Mais usados"}</p>
        <ul className={`max-h-80 overflow-y-auto rounded-xl border font-sans ${box} divide-y divide-[#4e5e59] dark:divide-[#51322c]`}>
          {list.length === 0 && <li className={`p-4 text-sm ${muted}`}>Nenhum alimento encontrado.</li>}
          {list.map((f) => (
            <li key={f.id} className="px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 leading-tight"><span className="text-foreground">{f.name}</span> <span className={`text-sm ${muted}`}>{fmt(Number(f.kcal))} kcal/100g</span><span className={`block text-[11px] ${accent}`}>Item</span></span>
                <button type="button" aria-label={`Adicionar ${f.name}`} onClick={() => setPending({ f, g: String(defaultGrams(f)) })} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#4e5e59] dark:border-[#51322c] ${accent}`}><Plus className="h-5 w-5" /></button>
              </div>
              {pending?.f.id === f.id && (
                <div className="mt-2 flex items-center gap-2">
                  <span className={`text-sm ${muted}`}>Quantidade:</span>
                  <input autoFocus inputMode="decimal" className={`h-9 w-20 rounded-lg border text-center text-base ${box}`} value={pending.g} onChange={(e) => setPending({ f, g: e.target.value })} />
                  <span className={`text-sm ${accent}`}>g</span>
                  <Button size="sm" className="ml-auto" onClick={() => { const g = Number(pending.g.replace(",", ".")); if (!(g > 0)) { toast.error("Informe a quantidade"); return; } onPick?.(f, g); setOpen(false); }}>Confirmar</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {patientId && (suggest === null
          ? <div className="flex justify-end"><button type="button" onClick={() => setSuggest("")} className={`rounded-lg border px-3 py-1.5 font-sans text-sm ${box} ${accent}`}>Sugerir item/receita</button></div>
          : <div className={`space-y-2 rounded-xl border p-3 ${box}`}>
              <input className="w-full bg-transparent font-sans text-sm outline-none" placeholder="Nome e descrição do item/receita" value={suggest} onChange={(e) => setSuggest(e.target.value)} />
              <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setSuggest(null)}>Cancelar</Button><Button size="sm" onClick={sendSuggestion}>Enviar</Button></div>
            </div>)}
      </DialogContent>
    </Dialog>
  );
}
