import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { canAddDailyNote, canEditDailyNote, DAILY_NOTE_MAX_CHARS, DAILY_NOTES_LIMIT } from "@/lib/daily-notes";
import { resetIosInputZoom } from "@/lib/ios-input-zoom";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type Note = { id: string; content: string; created_at: string };

const card = "rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] px-5 py-4 dark:border-[#51322c] dark:bg-[#2b2b2b]";
const field = "w-full resize-none rounded-xl border border-[#4e5e59] bg-background px-4 py-3 font-sans text-sm text-ink placeholder:text-muted-foreground focus:outline-hidden dark:border-[#51322c]";
const saveBtn = "rounded-lg bg-[#1D473B] px-5 py-1.5 font-sans text-sm font-normal text-white disabled:opacity-50 dark:bg-[#F25830] dark:text-black";
const icon = "text-[#1D473B] dark:text-[#F25830]";

/** Notas do dia escritas pelo paciente: até 10 por dia, edição/exclusão por 48h. */
export function DailyNotes({ patientId, date, readOnly }: { patientId: string; date: string; readOnly: boolean }) {
  const qc = useQueryClient();
  const key = ["daily-notes", patientId, date];
  const { data: notes = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await db.from("daily_notes").select("id,content,created_at").eq("patient_id", patientId).eq("log_date", date).order("created_at");
      if (res.error) throw res.error;
      return res.data as Note[];
    },
  });
  const [text, setText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [busy, setBusy] = useState(false);

  function clearInputZoom() {
    (document.activeElement as HTMLElement | null)?.blur();
    resetIosInputZoom();
  }

  async function run(fn: () => Promise<{ error: unknown }>, ok: string) {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) { toast.error("Não foi possível salvar a nota."); return false; }
    toast.success(ok);
    qc.invalidateQueries({ queryKey: key });
    clearInputZoom();
    return true;
  }

  async function add() {
    const content = text.trim();
    if (!content) return;
    if (!canAddDailyNote(notes.length)) { toast.error(`Limite de ${DAILY_NOTES_LIMIT} notas por dia.`); return; }
    if (await run(() => db.from("daily_notes").insert({ patient_id: patientId, log_date: date, content }), "Nota salva")) setText("");
  }
  async function saveEdit(id: string) {
    const content = editText.trim();
    if (!content) return;
    if (await run(() => db.from("daily_notes").update({ content }).eq("id", id), "Nota atualizada")) setEditingId(null);
  }
  async function remove(id: string) {
    await run(() => db.from("daily_notes").delete().eq("id", id), "Nota excluída");
  }

  return (
    <>
      {notes.map((n, i) => {
        const editable = !readOnly && canEditDailyNote(n.created_at);
        return (
          <div key={n.id} className={card}>
            <h3 className="font-display text-lg font-normal text-ink">Nota {i + 1}</h3>
            {editingId === n.id ? (
              <div className="mt-2 space-y-2">
                <textarea value={editText} onChange={(e) => setEditText(e.target.value)} maxLength={DAILY_NOTE_MAX_CHARS} rows={3} className={field} aria-label={`Editar nota ${i + 1}`} />
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => saveEdit(n.id)} className={saveBtn}>Salvar</button>
                  <button type="button" onClick={() => setEditingId(null)} className="px-3 font-sans text-sm text-muted-foreground">Cancelar</button>
                </div>
              </div>
            ) : (
              <p className="mt-2 whitespace-pre-line break-words font-sans text-sm text-ink">{n.content}</p>
            )}
            {editable && editingId !== n.id && (
              <div className="mt-3 flex justify-end gap-3">
                <button type="button" aria-label={`Editar nota ${i + 1}`} onClick={() => { setEditingId(n.id); setEditText(n.content); }}><Pencil className={"h-5 w-5 " + icon} /></button>
                <button type="button" aria-label={`Excluir nota ${i + 1}`} disabled={busy} onClick={() => remove(n.id)}><Trash2 className={"h-5 w-5 " + icon} /></button>
              </div>
            )}
          </div>
        );
      })}
      {!readOnly && (
        <div className={card + " py-5"}>
          <h3 className="font-display text-lg font-normal text-ink">Notas do dia</h3>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={DAILY_NOTE_MAX_CHARS}
            rows={4}
            disabled={!canAddDailyNote(notes.length)}
            placeholder={canAddDailyNote(notes.length) ? "Lembretes, observações ou dúvidas para seu nutricionista." : `Limite de ${DAILY_NOTES_LIMIT} notas atingido neste dia.`}
            className={field + " mt-3"}
            aria-label="Notas do dia"
          />
          <button type="button" disabled={busy || !text.trim() || !canAddDailyNote(notes.length)} onClick={add} className={saveBtn + " mt-3"}>Salvar</button>
        </div>
      )}
    </>
  );
}
