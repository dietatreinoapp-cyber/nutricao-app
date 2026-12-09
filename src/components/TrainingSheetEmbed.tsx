import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Dumbbell, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TRAINING_DIARY_URL, resolveNutritionAppOrigin } from "@/lib/partner-apps";
import { createTrainingLoginToken } from "@/lib/training-sso.functions";
import { watchTrainingResume } from "@/lib/training-resume";
import { resetIosInputZoom } from "@/lib/ios-input-zoom";
import { originFromPartnerUrl, watchTrainingEmbedChrome } from "@/lib/training-embed-chrome";
import { isNonCurrentDiaryDate } from "@/lib/diary";
import { cn } from "@/lib/utils";
import { useTrainingEmbedChrome } from "@/components/TrainingEmbedChrome";

type TrainingSheetEmbedProps = {
  openRequest?: number;
  selectedDate?: string;
  /** Inline: ficha na aba Treinos, sem modal que cobre a navegação. */
  placement?: "modal" | "inline";
  className?: string;
};

export function TrainingSheetEmbed({ openRequest = 0, selectedDate, placement = "modal", className }: TrainingSheetEmbedProps) {
  const { setWorkoutActive } = useTrainingEmbedChrome();
  const setWorkoutActiveRef = useRef(setWorkoutActive);
  setWorkoutActiveRef.current = setWorkoutActive;
  const issue = useServerFn(createTrainingLoginToken);
  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resumeFailed, setResumeFailed] = useState(false);
  const issuing = useRef(false);
  const requestId = useRef(0);
  const issueRef = useRef(issue);
  issueRef.current = issue;
  const isOpen = src !== null;
  const open = async () => {
    if (issuing.current) return;
    issuing.current = true;
    const id = ++requestId.current;
    setBusy(true);
    setResumeFailed(false);
    try {
      const { token } = await issueRef.current();
      if (id !== requestId.current) return;
      if (!token) throw new Error("Training login unavailable");
      const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
      const params = new URLSearchParams({ embed: "1", theme, parent: resolveNutritionAppOrigin() });
      if (selectedDate) params.set("date", selectedDate);
      setSrc(`${TRAINING_DIARY_URL}/?${params.toString()}#sso=${encodeURIComponent(token)}`);
    } catch {
      if (id !== requestId.current) return;
      setResumeFailed(true);
      toast.error("Não foi possível conectar sua ficha de treino. Tente novamente quando tiver conexão.");
    } finally {
      if (id === requestId.current) { issuing.current = false; setBusy(false); }
    }
  };
  const close = () => {
    requestId.current += 1;
    issuing.current = false;
    setBusy(false);
    setResumeFailed(false);
    setWorkoutActive(false);
    setSrc(null);
  };
  const openRef = useRef(open);
  openRef.current = open;
  const handledOpenRequest = useRef(0);
  useEffect(() => {
    if (openRequest <= handledOpenRequest.current) return;
    handledOpenRequest.current = openRequest;
    void openRef.current();
  }, [openRequest]);
  useEffect(() => () => {
    requestId.current += 1;
    issuing.current = false;
    setWorkoutActiveRef.current(false);
  }, []);
  const trainingOrigin = originFromPartnerUrl(TRAINING_DIARY_URL);
  useEffect(() => {
    if (!src || !trainingOrigin) {
      setWorkoutActive(false);
      return;
    }
    return watchTrainingEmbedChrome({
      window,
      allowedTrainingOrigin: trainingOrigin,
      onActiveChange: setWorkoutActive,
      onResetInputZoom: resetIosInputZoom,
    });
  }, [src, setWorkoutActive, trainingOrigin]);
  useEffect(() => {
    if (!src) return;
    if (placement === "inline") {
      return watchTrainingResume({
        document,
        window,
        ...(navigator.wakeLock ? { wakeLock: navigator.wakeLock } : {}),
        onResume: () => { void openRef.current(); },
      });
    }
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const stop = watchTrainingResume({
      document,
      window,
      ...(navigator.wakeLock ? { wakeLock: navigator.wakeLock } : {}),
      onResume: () => { void openRef.current(); },
    });
    window.addEventListener("keydown", onKey);
    return () => { stop(); document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [isOpen, placement, src]);
  useEffect(() => {
    if (!src || !selectedDate) return;
    setSrc((current) => {
      if (!current) return current;
      const hashAt = current.indexOf("#");
      const base = hashAt >= 0 ? current.slice(0, hashAt) : current;
      const hash = hashAt >= 0 ? current.slice(hashAt) : "";
      try {
        const url = new URL(base);
        if (url.searchParams.get("date") === selectedDate) return current;
        url.searchParams.set("date", selectedDate);
        return `${url.toString()}${hash}`;
      } catch {
        return current;
      }
    });
  }, [selectedDate, src]);
  const dateNotice = selectedDate && isNonCurrentDiaryDate(selectedDate) ? (
    <p role="alert" className="border-b bg-secondary px-4 py-3 text-center font-sans text-sm font-medium text-secondary-foreground">
      Atenção: você está registrando o treino em {new Date(`${selectedDate}T12:00:00`).toLocaleDateString("pt-BR")}, uma data diferente do dia atual.
    </p>
  ) : null;
  if (placement === "inline") {
    return (
      <div className={cn("flex min-h-0 flex-1 flex-col bg-background", className)} data-tour="treino-embed">
        {dateNotice}
        <div className="relative flex min-h-0 flex-1 flex-col bg-background">
          {(busy && !src) || (!src && !resumeFailed) ? (
            <div
              className={cn(
                "flex min-h-[min(70dvh,calc(100dvh-14rem))] flex-1 flex-col bg-background",
                busy && "items-center justify-center gap-2 text-sm text-muted-foreground",
              )}
              aria-busy={busy || !src}
              aria-label="Ficha de treino"
            >
              {busy ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
                  <span role="status">Conectando ficha de treino…</span>
                </>
              ) : null}
            </div>
          ) : null}
          {resumeFailed && !busy && !src ? (
            <div className="flex min-h-[min(70dvh,calc(100dvh-14rem))] flex-1 flex-col items-center justify-center gap-3 bg-background px-4 text-center text-sm text-muted-foreground">
              <p>Não foi possível carregar sua ficha.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void open()}>
                <RefreshCw className="h-4 w-4" />
                Tentar novamente
              </Button>
            </div>
          ) : null}
          {busy && src ? (
            <div
              role="status"
              className="absolute right-2 top-2 z-10 flex items-center gap-2 rounded-full bg-background/90 px-3 py-1 text-xs text-muted-foreground shadow-none"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Reconectando…
            </div>
          ) : null}
          {resumeFailed && !busy && src ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="absolute right-2 top-2 z-10 bg-background/90"
              onClick={() => void open()}
            >
              <RefreshCw className="h-4 w-4" />
              Reconectar
            </Button>
          ) : null}
          {src ? (
            <iframe
              title="Ficha de treino"
              src={src}
              allow="clipboard-write; screen-wake-lock"
              className="min-h-[min(70dvh,calc(100dvh-14rem))] w-full flex-1 border-0 bg-background p-0 shadow-none"
            />
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <>
      <Button type="button" className="w-full" disabled={busy} onClick={() => void open()}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dumbbell className="h-4 w-4" />}Abrir minha ficha de treino
      </Button>
      {dateNotice}
      {src && typeof document !== "undefined" && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Ficha de treino" className="fixed inset-0 z-[100] flex flex-col bg-background">
          <div className="flex shrink-0 items-center gap-2 border-b px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <Button type="button" variant="ghost" size="sm" onClick={close}><ArrowLeft className="h-4 w-4" />Voltar</Button>
            <span className="font-display text-sm font-medium">Ficha de treino</span>
            {busy && <span role="status" className="ml-auto flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Reconectando…</span>}
            {resumeFailed && !busy && <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => void open()}><RefreshCw className="h-4 w-4" />Reconectar</Button>}
          </div>
          {dateNotice}
          <iframe title="Ficha de treino" src={src} allow="clipboard-write; screen-wake-lock" className="w-full flex-1 border-0 bg-background" />
        </div>,
        document.body
      )}
    </>
  );
}
