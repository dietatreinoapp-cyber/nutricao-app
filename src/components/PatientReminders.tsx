import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { reminderVisibleOn } from "@/lib/patient-dashboard";

/** Highlighted cards with the professional's messages scheduled for the given day; the patient can dismiss them. */
export function PatientReminders({ patientId, date }: { patientId?: string | undefined; date: string }) {
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["my-reminders", patientId],
    enabled: !!patientId,
    queryFn: async () => {
      const { data, error } = await supabase.from("patient_reminders").select("id, message, show_on, repeat_days, dismissed_on").eq("patient_id", patientId!);
      if (error) throw error;
      return data;
    },
  });
  const dismiss = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("patient_reminders").update({ dismissed_on: date }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-reminders", patientId] }),
  });
  const visible = data.filter((r) => reminderVisibleOn(r, date));
  if (!visible.length) return null;
  return (
    <div className="space-y-2">
      {visible.map((r) => (
        <div key={r.id} className="flex gap-3 rounded-xl border-2 border-accent bg-accent/10 p-4">
          <Bell className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Mensagem do seu nutricionista</p>
            <p className="mt-1 whitespace-pre-line text-sm">{r.message}</p>
          </div>
          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 self-start text-accent hover:bg-accent/15" aria-label="Excluir mensagem" title="Excluir mensagem" disabled={dismiss.isPending} onClick={() => dismiss.mutate(r.id)}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      ))}
    </div>
  );
}
