import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MessageCircle, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LEAD_SOURCES, LEAD_STATUS, leadDueToday, whatsappLink } from "@/lib/billing";
import { todayISO } from "@/lib/patient-dashboard";
import { professionalId } from "@/routes/_authenticated/profissional.index";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const br = (d?: string | null) => (d ? d.split("-").reverse().join("/") : "—");

type Lead = { id: string; full_name: string; whatsapp: string | null; source: string; referred_by: string | null; interest: string | null; status: string; next_contact_date: string | null; notes: string | null; converted_patient_id: string | null };
type F = { full_name: string; whatsapp: string; source: string; referred_by: string; interest: string; status: string; next_contact_date: string; notes: string };
const EMPTY: F = { full_name: "", whatsapp: "", source: "instagram", referred_by: "", interest: "", status: "novo", next_contact_date: "", notes: "" };

const leadsQuery = {
  queryKey: ["leads"],
  queryFn: async (): Promise<Lead[]> => {
    const userId = await professionalId();
    const { data, error } = await db.from("leads").select("*").eq("created_by", userId).order("next_contact_date", { ascending: true, nullsFirst: false });
    if (error) throw error;
    return data ?? [];
  },
};

export function LeadsBoard() {
  const qc = useQueryClient();
  const { data: leads = [] } = useQuery(leadsQuery);
  const [edit, setEdit] = useState<Lead | "new" | null>(null);
  const [fStatus, setFStatus] = useState("abertos");
  const today = todayISO();
  const due = leads.filter((l) => leadDueToday(l, today));
  const list = leads.filter((l) => fStatus === "todos" || (fStatus === "abertos" ? l.status !== "fechou" && l.status !== "perdido" : l.status === fStatus));
  const refresh = () => qc.invalidateQueries({ queryKey: ["leads"] });

  async function convert(l: Lead) {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { toast.error("Sua sessão expirou."); return; }
    const { data: p, error } = await supabase.from("patients").insert({ full_name: l.full_name, whatsapp: l.whatsapp, goal: l.interest, notes: l.notes, professional_id: u.user.id, plan_start_date: today }).select("id").single();
    if (error) { toast.error(error.message); return; }
    await db.from("leads").update({ status: "fechou", converted_patient_id: p.id }).eq("id", l.id);
    toast.success(`${l.full_name} agora é paciente. Complete o plano na Lista de Pacientes.`);
    refresh(); qc.invalidateQueries({ queryKey: ["patients"] });
  }
  async function remove(l: Lead) {
    if (!confirm(`Excluir ${l.full_name}?`)) return;
    const { error } = await db.from("leads").delete().eq("id", l.id);
    if (error) toast.error(error.message); else { toast.success("Excluído"); refresh(); }
  }

  return (
    <div className="space-y-4">
      {due.length > 0 && (
        <div className="rounded-xl border-2 border-accent bg-card p-4">
          <p className="font-semibold">Contatos para hoje ({due.length})</p>
          <ul className="mt-2 space-y-1 text-sm">
            {due.map((l) => {
              const link = whatsappLink(l.whatsapp, `Olá, ${l.full_name.split(" ")[0]}! Tudo bem? Aqui é da consultoria Caio Correa Goulart.`);
              return <li key={l.id} className="flex items-center justify-between gap-2"><span>{l.full_name} · {LEAD_STATUS[l.status]}{l.next_contact_date! < today && <span className="text-destructive"> · atrasado ({br(l.next_contact_date)})</span>}</span>
                {link && <Button size="sm" variant="outline" asChild><a href={link} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" />WhatsApp</a></Button>}</li>;
            })}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setEdit("new")}><Plus />Novo possível paciente</Button>
        <Select value={fStatus} onValueChange={setFStatus}>
          <SelectTrigger className="w-full sm:w-52" aria-label="Filtrar status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="abertos">Em aberto</SelectItem>
            <SelectItem value="todos">Todos</SelectItem>
            {Object.entries(LEAD_STATUS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {list.length === 0 ? <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">Nenhum possível paciente aqui.</p> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((l) => {
            const link = whatsappLink(l.whatsapp, `Olá, ${l.full_name.split(" ")[0]}! Tudo bem?`);
            return (
              <div key={l.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{l.full_name}</p>
                    <p className="text-xs text-muted-foreground">{LEAD_SOURCES[l.source] ?? l.source}{l.referred_by ? ` · indicado por ${l.referred_by}` : ""}</p>
                  </div>
                  <Badge variant={l.status === "fechou" ? "default" : l.status === "perdido" ? "secondary" : "outline"}>{LEAD_STATUS[l.status] ?? l.status}</Badge>
                </div>
                {l.interest && <p className="mt-2 text-sm">{l.interest}</p>}
                <p className={`mt-1 text-xs ${leadDueToday(l, today) ? "font-semibold text-accent" : "text-muted-foreground"}`}>Próximo contato: {br(l.next_contact_date)}</p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {link && <Button size="sm" variant="outline" asChild><a href={link} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" />WhatsApp</a></Button>}
                  {!l.converted_patient_id && <Button size="sm" onClick={() => convert(l)}><UserPlus className="h-4 w-4" />Converter em paciente</Button>}
                  <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => setEdit(l)}><Pencil className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Excluir" onClick={() => remove(l)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <LeadDialog lead={edit} onClose={() => setEdit(null)} onSaved={refresh} />
    </div>
  );
}

function LeadDialog({ lead, onClose, onSaved }: { lead: Lead | "new" | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<F>(EMPTY);
  const [key, setKey] = useState<string | null>(null);
  const k = lead === "new" ? "new" : lead?.id ?? null;
  if (k !== key) {
    setKey(k);
    setF(lead && lead !== "new" ? { full_name: lead.full_name, whatsapp: lead.whatsapp ?? "", source: lead.source, referred_by: lead.referred_by ?? "", interest: lead.interest ?? "", status: lead.status, next_contact_date: lead.next_contact_date ?? "", notes: lead.notes ?? "" } : EMPTY);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const name = f.full_name.trim().slice(0, 120);
    if (!name) { toast.error("Informe o nome."); return; }
    const userId = await professionalId();
    const values = {
      full_name: name, whatsapp: f.whatsapp.replace(/[^\d+()\s-]/g, "").slice(0, 25) || null, source: f.source,
      referred_by: f.referred_by.trim().slice(0, 120) || null, interest: f.interest.trim().slice(0, 300) || null, status: f.status,
      next_contact_date: f.next_contact_date || null, notes: f.notes.trim().slice(0, 1000) || null,
      created_by: userId,
    };
    const { error } = lead && lead !== "new"
      ? await db.from("leads").update(values).eq("id", lead.id).eq("created_by", userId)
      : await db.from("leads").insert(values);
    if (error) { toast.error(error.message); return; }
    toast.success("Salvo"); onSaved(); onClose();
  }
  const sel = (label: string, field: keyof F, opts: Record<string, string>) => (
    <div className="space-y-1.5"><Label>{label}</Label>
      <Select value={f[field]} onValueChange={(v) => setF({ ...f, [field]: v })}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>{Object.entries(opts).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
  const inp = (label: string, field: keyof F, type = "text") => (
    <div className="space-y-1.5"><Label>{label}</Label><Input type={type} value={f[field]} onChange={(e) => setF({ ...f, [field]: e.target.value })} required={field === "full_name"} /></div>
  );
  return (
    <Dialog open={!!lead} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{lead === "new" ? "Novo possível paciente" : "Editar possível paciente"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">{inp("Nome", "full_name")}</div>
          {inp("WhatsApp (com DDD)", "whatsapp", "tel")}
          {sel("Origem", "source", LEAD_SOURCES)}
          {inp("Quem indicou", "referred_by")}
          {sel("Status", "status", LEAD_STATUS)}
          <div className="sm:col-span-2">{inp("Interesse (ex.: emagrecimento, dieta + treino)", "interest")}</div>
          {inp("Próximo contato", "next_contact_date", "date")}
          <div className="sm:col-span-2 space-y-1.5"><Label>Observações</Label><Textarea value={f.notes} maxLength={1000} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          <Button type="submit" className="sm:col-span-2">Salvar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
