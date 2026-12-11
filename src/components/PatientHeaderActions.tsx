import { Bell, HelpCircle, Link2, LogOut, Settings, SlidersHorizontal, UserRound } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { AccountSection, HelpSection } from "@/components/PatientSettingsSections";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { clearReadPatientNotices, getPatientNotices, readPatientNotice } from "@/lib/patient-notifications.functions";
import { hasUnreadNotices, readNoticesToClear, type PatientNotice } from "@/lib/patient-notifications";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PushToggle } from "@/components/PushToggle";
import { usePatientTour } from "@/components/PatientOnboarding";

const iconBtn = "rounded-full p-2 text-brand-ink transition hover:bg-chip-active";

/** Bell + gear in the patient header; theme toggle and logout live inside Settings. */
export function PatientHeaderActions({ onSignOut }: { onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const { tourActive, setSettingsSheetOpen } = usePatientTour();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fetchNotices = useServerFn(getPatientNotices);
  const markRead = useServerFn(readPatientNotice);
  const clearRead = useServerFn(clearReadPatientNotices);
  const { data: notices = [], isPending, isError, refetch } = useQuery({ queryKey: ["patient-notifications"], queryFn: () => fetchNotices(), refetchInterval: 30_000 });
  const read = useMutation({ mutationFn: markRead, onSuccess: () => qc.invalidateQueries({ queryKey: ["patient-notifications"] }), onError: () => toast.error("Não foi possível marcar o aviso como visualizado.") });
  const clearViewed = useMutation({
    mutationFn: () => clearRead(),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["patient-notifications"] });
      if (result.cleared > 0) toast.success(result.cleared === 1 ? "1 notificação removida." : `${result.cleared} notificações removidas.`);
    },
    onError: () => toast.error("Não foi possível limpar as notificações."),
  });
  const canClearViewed = readNoticesToClear(notices).length > 0;
  useEffect(() => {
    setSettingsSheetOpen(settingsOpen);
    return () => setSettingsSheetOpen(false);
  }, [settingsOpen, setSettingsSheetOpen]);
  const activate = async (notice: PatientNotice) => {
    if (!notice.read_at) {
      try { await read.mutateAsync({ data: { id: notice.id } }); } catch { return; }
    }
    if (notice.kind === "checkin" && notice.week_date) {
      setOpen(false);
      await navigate({ to: "/aluno", search: { checkin: notice.week_date } });
    } else if (notice.kind === "diet") {
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["my-diet"] });
      await navigate({ to: "/aluno", search: {} });
    }
  };
  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={hasUnreadNotices(notices) ? "Notificações não visualizadas" : "Notificações"} className={`${iconBtn} relative`}><Bell className="h-6 w-6" strokeWidth={1.6} />{hasUnreadNotices(notices) && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent" />}</button>
        </PopoverTrigger>
        <PopoverContent align="end" className="max-h-[70vh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto text-sm">
          <p className="font-display font-medium">Notificações</p>
          {canClearViewed && (
            <Button variant="ghost" size="sm" className="mt-2 h-auto px-0 text-xs text-muted-foreground underline" disabled={clearViewed.isPending} onClick={() => clearViewed.mutate()}>
              Limpar visualizadas
            </Button>
          )}
          {isPending ? <p className="mt-3 text-muted-foreground">Carregando avisos...</p> : isError ? <div className="mt-3"><p role="alert">Não foi possível carregar os avisos.</p><Button variant="outline" size="sm" onClick={() => refetch()}>Tentar novamente</Button></div> : !notices.length ? <p className="mt-3 text-muted-foreground">Nenhuma notificação pendente.</p> : <ul className="mt-3 divide-y">{notices.map((n) => <li key={n.id} className="space-y-2 py-3">
            <p className="flex items-center gap-2 font-medium">{!n.read_at && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />}{n.title}</p>
            <p className="whitespace-pre-line break-words text-muted-foreground">{n.message}</p>
            <p className="text-xs text-muted-foreground">{new Date(n.available_at).toLocaleDateString("pt-BR")}{n.week_date ? ` · Semana de ${n.week_date.split("-").reverse().join("/")}` : ""}</p>
            {(n.kind !== "reminder" || !n.read_at) && <Button variant="outline" size="sm" disabled={read.isPending} onClick={() => activate(n)}>{n.kind === "checkin" ? "Responder check-in" : n.kind === "diet" ? "Ver dieta" : "Marcar como visualizado"}</Button>}
          </li>)}</ul>}
        </PopoverContent>
      </Popover>
      <Sheet
        open={settingsOpen}
        onOpenChange={(next) => {
          if (!next && pushBusy) return;
          setSettingsOpen(next);
        }}
      >
        <SheetTrigger asChild>
          <button type="button" data-tour="patient-settings" aria-label="Configurações" className={iconBtn}><Settings className="h-6 w-6" strokeWidth={1.6} /></button>
        </SheetTrigger>
        <SheetContent
          side="right"
          className={cn(
            "w-80 overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]",
            settingsOpen && tourActive && "z-[90]",
          )}
          onInteractOutside={(e) => {
            if (tourActive || pushBusy) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (tourActive || pushBusy) e.preventDefault();
          }}
          onFocusOutside={(e) => {
            if (pushBusy) e.preventDefault();
          }}
        >
          <SheetHeader><SheetTitle className="font-display">Configurações</SheetTitle></SheetHeader>
          <div className="mt-6 space-y-6 text-sm">
            <Section icon={UserRound} title="Conta">
              <AccountSection />
            </Section>
            <Section icon={SlidersHorizontal} title="Preferências">
              <div className="flex items-center justify-between"><span>Aparência (claro/escuro)</span><ThemeToggle /></div>
              <PushToggle onBusyChange={setPushBusy} />
            </Section>
            <Section icon={Link2} title="Vincular dados">
              <p className="text-muted-foreground">Integrações com relógios e apps de treino: em breve.</p>
            </Section>
            <Section icon={HelpCircle} title="Ajuda">
              <HelpSection onBeforeStartTour={() => setSettingsOpen(false)} />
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

function Section({ icon: Icon, title, children }: { icon: typeof Bell; title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 border-b border-header-line pb-4">
      <p className="flex items-center gap-2 font-display font-medium text-brand-ink"><Icon className="h-4 w-4" />{title}</p>
      {children}
    </div>
  );
}
