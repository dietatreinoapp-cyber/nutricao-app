import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquareText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type Row = { id: string; message: string; read_at: string | null; created_at: string; patients: { full_name: string } | null };

/** Sugestões de melhoria do app enviadas pelos pacientes (Configurações > Ajuda). */
export function AppFeedbackInbox() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["app-feedback"],
    queryFn: async (): Promise<Row[]> => {
      const { data, error } = await db.from("app_feedback").select("id,message,read_at,created_at,patients(full_name)").order("created_at", { ascending: false }).limit(30);
      if (error) return [];
      return data ?? [];
    },
  });
  const unread = data.filter((r) => !r.read_at);
  if (!data.length) return null;
  const markRead = async (id: string) => { await db.from("app_feedback").update({ read_at: new Date().toISOString() }).eq("id", id); qc.invalidateQueries({ queryKey: ["app-feedback"] }); };
  return (
    <details className="rounded-xl border bg-card p-4" open={unread.length > 0}>
      <summary className="flex cursor-pointer items-center gap-2 font-display font-medium">
        <MessageSquareText className="h-4 w-4 text-accent" />Feedback do app
        {unread.length > 0 && <span className="rounded-full bg-accent px-2 text-xs text-accent-foreground">{unread.length} novo(s)</span>}
      </summary>
      <ul className="mt-3 divide-y text-sm">{data.map((r) => (
        <li key={r.id} className="space-y-1 py-2">
          <p className="flex items-center gap-2 font-medium">{!r.read_at && <span className="h-2 w-2 rounded-full bg-accent" />}{r.patients?.full_name ?? "Paciente"} <span className="text-xs font-normal text-muted-foreground">{new Date(r.created_at).toLocaleDateString("pt-BR")}</span></p>
          <p className="whitespace-pre-line text-muted-foreground">{r.message}</p>
          {!r.read_at && <Button size="sm" variant="ghost" onClick={() => markRead(r.id)}>Marcar como lido</Button>}
        </li>
      ))}</ul>
    </details>
  );
}
