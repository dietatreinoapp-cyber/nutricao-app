import { Bell, HelpCircle, LogOut, Settings, SlidersHorizontal, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PushToggle } from "@/components/PushToggle";
import { duplicateIds, splitNotices, type ProNotice } from "@/lib/pro-notifications";

const CLEAR_KEY = "ccg-pro-notif-cleared";
const db = supabase as any;
const iconBtn = "rounded-full p-2 text-brand-ink transition hover:bg-chip-active";

/** Bell + gear for the professional header, mirroring the patient layout. */
export function ProfessionalHeaderActions({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const qc = useQueryClient();
  const { data: notices = [], isPending } = useQuery({
    queryKey: ["pro-notifications"],
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<ProNotice[]> => {
      const { data, error } = await db.from("professional_notifications").select("id,kind,title,message,read_at,created_at,patient_id").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const [view, setView] = useState<"ativas" | "vistas">("ativas");
  const [cleared, setCleared] = useState<string | null>(null);
  useEffect(() => { setCleared(localStorage.getItem(CLEAR_KEY)); }, []);
  // Realtime: new or updated notices show up instantly; polling stays as a fallback.
  useEffect(() => {
    const ch = supabase.channel("pro-notifications")
      .on("postgres_changes", { event: "*", schema: "public", table: "professional_notifications" }, () => qc.invalidateQueries({ queryKey: ["pro-notifications"] }))
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc]);
  const { active: unread, history } = splitNotices(notices, cleared);
  const shown = view === "ativas" ? unread : history;
  const clearSeen = () => { const now = new Date().toISOString(); localStorage.setItem(CLEAR_KEY, now); setCleared(now); };
  const mark = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await db.from("professional_notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
      if (error) throw error;
    },
    onMutate: async (ids: string[]) => {
      const now = new Date().toISOString();
      qc.setQueryData<ProNotice[]>(["pro-notifications"], (old) => old?.map((n) => (ids.includes(n.id) ? { ...n, read_at: now } : n)));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["pro-notifications"] }),
    onError: () => toast.error("Não foi possível marcar como lida."),
  });

  return (
    <div className="flex items-center gap-1">
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" aria-label={unread.length ? `${unread.length} notificações não lidas` : "Notificações"} className={`${iconBtn} relative`}>
            <Bell className="h-6 w-6" strokeWidth={1.6} />
            {unread.length > 0 && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent" />}
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="max-h-[70vh] w-96 max-w-[calc(100vw-2rem)] overflow-y-auto text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display font-medium">Notificações</p>
            {view === "ativas" && unread.length > 0 && <Button variant="ghost" size="sm" onClick={() => mark.mutate(notices.filter((n) => !n.read_at).map((n) => n.id))}>Marcar todas como vistas</Button>}
            {view === "vistas" && history.length > 0 && <Button variant="ghost" size="sm" onClick={clearSeen}>Limpar vistas</Button>}
          </div>
          <div className="mt-2 flex gap-1">
            {(["ativas", "vistas"] as const).map((v) => (
              <button key={v} type="button" onClick={() => setView(v)} className={`rounded-full border px-3 py-0.5 text-xs ${view === v ? "border-primary bg-primary text-primary-foreground" : ""}`}>
                {v === "ativas" ? `Novas (${unread.length})` : `Vistas (${history.length})`}
              </button>
            ))}
          </div>
          {isPending ? <p className="mt-3 text-muted-foreground">Carregando...</p> : !shown.length ? <p className="mt-3 text-muted-foreground">{view === "ativas" ? "Nenhuma novidade dos pacientes." : "Nenhuma notificação vista."}</p> : (
            <ul className="mt-2 divide-y">
              {shown.map((n) => (
                <li key={n.id} className={`space-y-1 py-3 ${n.read_at ? "opacity-70" : ""}`}>
                  <p className="flex items-center gap-2 font-medium">{!n.read_at && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />}{n.title}</p>
                  <p className="break-words text-muted-foreground">{n.message}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
                    {!n.read_at && <button type="button" className="text-xs font-medium text-accent underline" onClick={() => mark.mutate(duplicateIds(notices, n))}>Marcar como vista</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
      <Sheet>
        <SheetTrigger asChild>
          <button type="button" aria-label="Configurações" className={iconBtn}><Settings className="h-6 w-6" strokeWidth={1.6} /></button>
        </SheetTrigger>
        <SheetContent side="right" className="w-80 overflow-y-auto">
          <SheetHeader><SheetTitle className="font-display">Configurações</SheetTitle></SheetHeader>
          <div className="mt-6 space-y-6 text-sm">
            <Section icon={UserRound} title="Conta">
              <p className="text-muted-foreground break-all">{email}</p>
              <PasswordForm />
            </Section>
            <Section icon={SlidersHorizontal} title="Preferências">
              <div className="flex items-center justify-between"><span>Aparência (claro/escuro)</span><ThemeToggle /></div>
              <PushToggle />
              <p className="text-xs text-muted-foreground">Receba avisos de treinos, peso e check-ins dos pacientes mesmo com o app fechado. No iPhone, adicione o app à Tela de Início antes de ativar.</p>
            </Section>
            <Section icon={HelpCircle} title="Ajuda">
              <p className="text-muted-foreground">Você é avisado quando um paciente registra treino ou cardio, atualiza o peso ou responde o check-in semanal.</p>
            </Section>
            <button type="button" onClick={onSignOut} className="flex w-full items-center gap-2 rounded-lg border border-header-line px-3 py-2 font-medium text-destructive">
              <LogOut className="h-4 w-4" /> Sair da conta
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function PasswordForm() {
  const [pw, setPw] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) { toast.error("A senha precisa ter pelo menos 8 caracteres."); return; }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setSaving(false);
    if (error) toast.error("Não foi possível alterar a senha."); else { toast.success("Senha alterada."); setPw(""); }
  };
  return (
    <form onSubmit={save} className="flex gap-2">
      <Input type="password" autoComplete="new-password" placeholder="Nova senha" value={pw} onChange={(e) => setPw(e.target.value)} />
      <Button type="submit" size="sm" disabled={saving}>Salvar</Button>
    </form>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof Bell; title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 border-b border-header-line pb-4">
      <p className="flex items-center gap-2 font-display font-medium text-brand-ink"><Icon className="h-4 w-4" />{title}</p>
      {children}
    </div>
  );
}
