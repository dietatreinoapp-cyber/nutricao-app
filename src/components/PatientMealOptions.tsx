import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { rescaleLoggedItem } from "@/lib/diary";
import { canAddMealOption, mealOptionItems, validMealOptionName, MAX_MEAL_OPTION_NAME_LENGTH, toLogItems, type LogItem, type PlanItem } from "@/lib/diary-log";
import { fmt, sumMacros } from "@/lib/nutrition";
import { snackPrescription, type LinkedSnack } from "@/lib/snack-options";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type SavedOption = { id: string; name: string; items: LogItem[]; patientOwned?: boolean; notes?: string | null; preparation?: string | null; kind?: string };
export type SnackLink = LinkedSnack;

export function PatientMealOptions({ patientId, mealId, professionalOptions, currentItems, onRegister, onSelect, onOriginal, snacks = [], creating = false, onNew, onSaved }: {
  creating?: boolean;
  onNew?: () => void;
  onSaved?: (name: string) => void;
  onSelect?: (items: LogItem[], name?: string, preparation?: string | null) => void;
  onOriginal?: () => void;
  snacks?: SnackLink[];
  patientId: string;
  mealId: string;
  professionalOptions: { id: string; name?: string | null; notes?: string | null; meal_items: PlanItem[] }[];
  currentItems: LogItem[];
  onRegister: (source: string, items: LogItem[]) => Promise<void>;
}) {
  const qc = useQueryClient();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const key = ["patient-meal-options", patientId, mealId];
  const { data: own = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await db.from("patient_meal_options").select("id,name,items").eq("patient_id", patientId).eq("meal_id", mealId).order("position");
      if (error) throw error;
      return (data ?? []) as SavedOption[];
    },
  });
  const prescribed: SavedOption[] = [
    ...professionalOptions.map((option, index) => ({ id: option.id, name: option.name?.trim() || `Substituição ${index + 1}`, notes: option.notes ?? null, kind: "Substituição do nutricionista", items: toLogItems(option.meal_items) })),
    ...snacks.map((link) => snackPrescription(link)).filter((option): option is NonNullable<typeof option> => option !== null).map((option) => ({ ...option, items: toLogItems(option.items) })),
  ].filter((o) => o.items.length > 0);
  const mine: SavedOption[] = own.map((option) => ({ ...option, patientOwned: true }));
  const options = [...prescribed, ...mine];

  async function saveOption() {
    const items = mealOptionItems(currentItems);
    if (!items.length) { toast.error("Selecione ao menos um alimento"); return; }
    if (!validMealOptionName(name)) { toast.error(`Informe um nome de até ${MAX_MEAL_OPTION_NAME_LENGTH} caracteres`); return; }
    if (!canAddMealOption(mine.length)) { toast.info("Você pode manter até três opções por refeição"); return; }
    setSaving(true);
    try {
      const { error } = await db.from("patient_meal_options").insert({ patient_id: patientId, meal_id: mealId, name: name.trim(), items, position: own.length });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: key });
      toast.success("Nova opção salva");
      setNaming(false);
      onSaved?.(name.trim());
      setName("");
    } catch { toast.error("Não foi possível salvar a opção. Tente novamente."); }
    finally { setSaving(false); }
  }
  async function remove(id: string) {
    const { error } = await db.from("patient_meal_options").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: key });
  }

  const newButton = canAddMealOption(mine.length) && (
    <Button type="button" size="sm" variant="outline" className="min-w-0 flex-1 px-2 text-xs sm:text-sm" disabled={creating && !mealOptionItems(currentItems).length} onClick={() => { if (creating) { setName(""); setNaming(true); } else onNew?.(); }}>
      <Plus className="h-4 w-4" />{creating ? "Registrar nova opção" : "Nova opção"}
    </Button>
  );
  return <>
    {creating ? <div className="flex justify-end">{newButton}</div> : onSelect ? (
      <div className="ml-auto max-w-full space-y-2 rounded-lg border bg-card p-3">
        {options.map((option, index) => (
          <div key={option.id} className="flex items-center gap-2">
            <Button type="button" title={option.name} onClick={() => onSelect(option.items, option.name, option.preparation)} className="min-w-0 max-w-64 justify-start">
              <span className="truncate">Opção {index + 1} - {option.name}</span>
            </Button>
            {option.patientOwned && <Button type="button" size="icon" variant="ghost" aria-label={`Excluir opção ${index + 1}`} onClick={() => remove(option.id)}><Trash2 className="h-4 w-4" /></Button>}
          </div>
        ))}
        {options.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma opção salva.</p>}
        <div className="flex items-center justify-between gap-2">
          {newButton}
          {onOriginal && <Button type="button" size="sm" variant="outline" className="ml-auto min-w-0 flex-1 px-2 text-xs sm:text-sm" onClick={onOriginal}>Refeição original</Button>}
        </div>
      </div>
    ) : (
      <div className="space-y-3 rounded-lg border p-3">
        {options.map((option, index) => <OptionCard key={option.id} option={option} index={index} onRegister={onRegister} onRemove={option.patientOwned ? () => remove(option.id) : undefined} />)}
        {options.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma opção salva ainda.</p>}
        {newButton}
      </div>
    )}
    <Dialog open={naming} onOpenChange={(next) => { if (!saving) setNaming(next); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Registrar nova opção</DialogTitle><DialogDescription>Nome da refeição</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (!saving) void saveOption(); }}>
          <Input aria-label="Nome da refeição" maxLength={MAX_MEAL_OPTION_NAME_LENGTH} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Café da manhã com frutas" disabled={saving} />
          <p className="text-right text-xs text-muted-foreground">{name.length}/{MAX_MEAL_OPTION_NAME_LENGTH}</p>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" disabled={saving} onClick={() => setNaming(false)}>Cancelar</Button><Button type="submit" disabled={saving || !validMealOptionName(name)}>{saving ? "Salvando…" : "Salvar opção"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </>;

}

function OptionCard({ option, index, onRegister, onRemove }: { option: SavedOption; index: number; onRegister: (source: string, items: LogItem[]) => Promise<void>; onRemove?: (() => void) | undefined }) {
  const [choices, setChoices] = useState(() => option.items.map((item) => ({ eaten: true, grams: String(item.grams) })));
  const adjusted = option.items.map((item, k) => {
    const grams = Number(choices[k]?.grams.replace(",", ".")) || 0;
    const next = rescaleLoggedItem(item, choices[k]?.eaten ? grams : 0);
    return { ...next, planned_grams: item.grams, ...(choices[k]?.eaten ? {} : { omitted: true as const }) };
  });
  const picked = adjusted.filter((item) => !item.omitted);
  const total = sumMacros(picked);
  return (
    <div className="space-y-2 rounded-lg border bg-secondary/40 p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div><p className="font-display font-medium text-accent">{option.name}</p>{option.kind && <p className="text-[11px] text-muted-foreground">{option.kind}</p>}</div>
        {onRemove && <Button type="button" size="icon" variant="ghost" aria-label={`Excluir ${option.name}`} onClick={onRemove}><Trash2 className="h-4 w-4" /></Button>}
      </div>
      {option.notes && <p className="whitespace-pre-line rounded-md bg-background/60 p-2 text-xs italic text-muted-foreground">Obs.: {option.notes}</p>}
      <ul>{option.items.map((item, k) => (
        <li key={`${item.food_id}-${k}`} className="border-b py-2 last:border-b-0">
          <div className={`flex items-center gap-2 ${choices[k]?.eaten ? "" : "opacity-50"}`}>
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={choices[k]?.eaten} onChange={(e) => setChoices((all) => all.map((c, j) => j === k ? { ...c, eaten: e.target.checked } : c))} aria-label={`Consumi ${item.name}`} />
            <span className={`min-w-0 flex-1 ${choices[k]?.eaten ? "" : "line-through"}`}>{item.name}</span>
            <Input className="h-8 w-16 shrink-0 text-right" inputMode="decimal" disabled={!choices[k]?.eaten} value={choices[k]?.grams} onChange={(e) => setChoices((all) => all.map((c, j) => j === k ? { ...c, grams: e.target.value } : c))} aria-label={`Gramas de ${item.name}`} />
            <span className="text-xs text-muted-foreground">g</span>
          </div>
          {item.notes && <p className="mt-1 pl-6 text-xs italic text-muted-foreground">Obs.: {item.notes}</p>}
        </li>
      ))}</ul>
      <p className="text-xs text-muted-foreground"><span className="font-semibold text-accent">{fmt(total.kcal)} kcal</span> · P {fmt(total.protein, 1)}g · C {fmt(total.carbs, 1)}g · G {fmt(total.fat, 1)}g</p>
      {option.preparation && <details className="text-xs"><summary className="cursor-pointer font-display text-accent">Modo de preparo</summary><p className="mt-1 whitespace-pre-line text-muted-foreground">{option.preparation}</p></details>}
      <Button size="sm" variant="outline" disabled={!picked.length} onClick={() => onRegister(`opção ${index + 1}`, adjusted)}><Check className="h-4 w-4" />Registrar esta opção</Button>
    </div>
  );
}
