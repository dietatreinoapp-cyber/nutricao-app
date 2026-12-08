import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SpotlightStep = {
  title: string;
  text: string;
  tips?: string[];
  /** CSS selector for `[data-tour="…"]`. */
  target?: string;
  /** Optional diary carousel tab (or other prepare hook). */
  tab?: string;
  /** Expand the first meal accordion on the Diário (photo/voice/register steps). */
  openMeal?: boolean;
};

type Rect = { top: number; left: number; width: number; height: number };

function measureTarget(selector: string | undefined, scroll: boolean): Rect | null {
  if (!selector || typeof document === "undefined") return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  if (scroll) {
    el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }
  const fresh = el.getBoundingClientRect();
  if (fresh.width < 2 && fresh.height < 2) return null;
  const pad = 8;
  return {
    top: Math.max(8, fresh.top - pad),
    left: Math.max(8, fresh.left - pad),
    width: Math.min(window.innerWidth - 16, fresh.width + pad * 2),
    height: Math.min(window.innerHeight - 16, fresh.height + pad * 2),
  };
}

/** Overlay with a cutout around the live UI target and a coachmark card. */
export function SpotlightTour({
  open,
  step,
  stepIndex,
  stepCount,
  onClose,
  onPrev,
  onNext,
  onJump,
  footerStart,
}: {
  open: boolean;
  step: SpotlightStep;
  stepIndex: number;
  stepCount: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onJump: (index: number) => void;
  footerStart?: ReactNode;
}) {
  const [rect, setRect] = useState<Rect | null>(null);
  const scrollRaf = useRef<number | null>(null);
  const last = stepIndex === stepCount - 1;

  useLayoutEffect(() => {
    if (!open) {
      setRect(null);
      return;
    }
    const selector = step.target ? `[data-tour="${step.target}"]` : undefined;
    const measure = (scroll: boolean) => setRect(measureTarget(selector, scroll));
    const needsLayout = !!(step.tab || step.openMeal);
    const baseDelay = needsLayout ? 360 : 100;
    const timer = window.setTimeout(() => measure(true), baseDelay);
    const retry = step.target ? window.setTimeout(() => measure(true), baseDelay + 280) : undefined;
    const layoutRetry = needsLayout && step.target ? window.setTimeout(() => measure(true), baseDelay + 520) : undefined;
    const reflow = () => {
      if (scrollRaf.current != null) return;
      scrollRaf.current = requestAnimationFrame(() => {
        scrollRaf.current = null;
        measure(false);
      });
    };
    window.addEventListener("resize", reflow);
    window.addEventListener("scroll", reflow, true);
    return () => {
      window.clearTimeout(timer);
      if (retry !== undefined) window.clearTimeout(retry);
      if (layoutRetry !== undefined) window.clearTimeout(layoutRetry);
      if (scrollRaf.current != null) cancelAnimationFrame(scrollRaf.current);
      scrollRaf.current = null;
      window.removeEventListener("resize", reflow);
      window.removeEventListener("scroll", reflow, true);
    };
  }, [open, step.target, step.tab, step.openMeal, stepIndex]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const cardTop = rect
    ? Math.min(window.innerHeight - 280, rect.top + rect.height + 12)
    : Math.max(24, window.innerHeight * 0.2);
  const preferAbove = rect && rect.top + rect.height + 260 > window.innerHeight && rect.top > 220;
  const finalTop = preferAbove ? Math.max(16, rect!.top - 220) : cardTop;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] touch-manipulation"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-title"
    >
      <div className="absolute inset-0 bg-black/55" aria-hidden />
      {rect && (
        <div
          aria-hidden
          className="absolute z-[81] cursor-default rounded-2xl ring-2 ring-[#F25830] ring-offset-2 ring-offset-transparent"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
          }}
        />
      )}
      <div
        className={cn(
          "absolute z-[82] mx-4 flex w-[calc(100%-2rem)] max-h-[min(85dvh,calc(100dvh-2rem))] max-w-md flex-col rounded-2xl border border-border bg-card shadow-xl",
          !rect && "left-1/2 -translate-x-1/2",
        )}
        style={rect ? { top: finalTop, left: Math.min(Math.max(16, rect.left), window.innerWidth - 360) } : { top: finalTop }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-0">
          <p className="text-xs text-muted-foreground">
            Passo {stepIndex + 1} de {stepCount}
          </p>
          <h2 id="spotlight-title" className="mt-1 font-display text-xl font-semibold text-ink">
            {step.title}
          </h2>
          <p className="mt-2 font-sans text-sm text-foreground/85">{step.text}</p>
          {!!step.tips?.length && (
            <ul className="mt-3 space-y-1.5 rounded-lg bg-muted/50 p-3 text-left text-sm">
              {step.tips.map((tip) => (
                <li key={tip} className="text-foreground/90">
                  • {tip}
                </li>
              ))}
            </ul>
          )}
          {!rect && step.target && (
            <p className="mt-2 text-xs text-muted-foreground">
              O destaque aparece quando o controle estiver visível nesta tela.
            </p>
          )}
          <nav aria-label="Passos do tutorial" className="mt-3 flex justify-center gap-1.5">
            {Array.from({ length: stepCount }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Passo ${i + 1}`}
                aria-current={i === stepIndex ? "step" : undefined}
                onClick={() => onJump(i)}
                className={cn(
                  "h-2 rounded-full transition-all",
                  i === stepIndex ? "w-6 bg-primary" : "w-2 bg-muted-foreground/30",
                )}
              />
            ))}
          </nav>
        </div>
        <div className="shrink-0 space-y-0 p-4 pt-3">
          <div className="flex gap-2">
            {footerStart}
            {stepIndex > 0 ? (
              <Button type="button" variant="outline" className="flex-1" onClick={onPrev}>
                Voltar
              </Button>
            ) : (
              <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
                Pular
              </Button>
            )}
            <Button type="button" className="flex-1" onClick={() => (last ? onClose() : onNext())}>
              {last ? "Começar" : "Próximo"}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}