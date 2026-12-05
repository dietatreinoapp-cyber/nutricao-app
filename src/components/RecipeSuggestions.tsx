import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Lightbulb } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import type { LogItem } from "@/lib/diary-log";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
export type RecipeSuggestion = { id: string; name: string; preparation: string | null; items: LogItem[]; created_at?: string; patients: { full_name: string } | null };
type Status = "nova" | "arquivada";

export function RecipeSuggestions({ onUse }: { onUse: (suggestion: RecipeSuggestion) => void }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Status>("nova");
  const load = (status: Status) => async () => {
    const { data, error } = await db.from("recipe_suggestions").select("id,name,preparation,items,created_at,patients(full_name)").eq("status", status).order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    return (data ?? []) as RecipeSuggestion[];
  };
  const { data: fresh = [] } = useQuery({ queryKey: ["recipe-suggestions", "nova"], queryFn: load("nova") });
  const { data: archived = [] } = useQuery({ queryKey: ["recipe-suggestions", "arquivada"], queryFn: load("arquivada") });
  async function setStatus(id: string, status: Status) {
    const { error } = await db.from("recipe_suggestions").update({ status }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(status === "arquivada" ? "Sugestão arquivada" : "Sugestão restaurada");
    qc.invalidateQueries({ queryKey: ["recipe-suggestions"] });
  }
  if (!fresh.length && !archived.length) return null;
  const list = tab === "nova" ? fresh : archived;
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Lightbulb className="h-5 w-5 text-accent" />Sugestões dos pacientes</h2>
        <div className="flex gap-2">
          <Button size="sm" variant={tab === "nova" ? "default" : "outline"} onClick={() => setTab("nova")}>Novas ({fresh.length})</Button>
          <Button size="sm" variant={tab === "arquivada" ? "default" : "outline"} onClick={() => setTab("arquivada")}>Arquivadas ({archived.length})</Button>
        </div>
      </div>
      {list.length === 0 && <p className="text-sm text-muted-foreground">{tab === "nova" ? "Nenhuma sugestão nova." : "Nenhuma sugestão arquivada."}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((suggestion) => (
          <article key={suggestion.id} className="space-y-2 rounded-lg border p-3 text-sm">
            <div><p className="font-semibold">{suggestion.name}</p><p className="text-xs text-muted-foreground">{suggestion.patients?.full_name ?? "Paciente"}{suggestion.created_at ? ` · ${new Date(suggestion.created_at).toLocaleDateString("pt-BR")}` : ""}</p></div>
            <p className="line-clamp-2 text-xs text-muted-foreground">{suggestion.items.map((item) => `${item.name} (${item.grams}g)`).join(" · ")}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => onUse(suggestion)}>Usar como nova receita</Button>
              {tab === "nova"
                ? <Button size="sm" variant="ghost" onClick={() => setStatus(suggestion.id, "arquivada")}><Archive className="h-4 w-4" />Arquivar</Button>
                : <Button size="sm" variant="ghost" onClick={() => setStatus(suggestion.id, "nova")}><ArchiveRestore className="h-4 w-4" />Restaurar</Button>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
