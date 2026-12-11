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
  /** Let the student use controls behind the tour (e.g. settings → push “Ativar”). */
  allowAppInteraction?: boolean;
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
  passthroughOverlay = false,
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
  /** Clicks reach sheets/dialogs under the dim overlay (settings, push). */
  passthroughOverlay?: boolean;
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
    const baseDelay = needsLayout ? 420 : 100;
    const timer = window.setTimeout(() => measure(true), baseDelay);
    const retry = step.target ? window.setTimeout(() => measure(true), baseDelay + 300) : undefined;
    const layoutRetry = needsLayout && step.target ? window.setTimeout(() => measure(true), baseDelay + 580) : undefined;
    const layoutRetryLate = needsLayout && step.target ? window.setTimeout(() => measure(true), baseDelay + 900) : undefined;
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
      if (layoutRetryLate !== undefined) window.clearTimeout(layoutRetryLate);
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

  const blockOverlay = !passthroughOverlay;

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-[80] touch-manipulation",
        passthroughOverlay && "pointer-events-none",
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-title"
    >
      <div
        className={cn(
          "absolute inset-0 z-[80] bg-black/55",
          passthroughOverlay && "pointer-events-none",
        )}
        aria-hidden
        onPointerDown={blockOverlay ? (e) => e.preventDefault() : undefined}
      />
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
      <div className="pointer-events-none fixed inset-0 z-[82] flex items-center justify-center p-4">
        <div
          data-tour-coachmark
          className="pointer-events-auto flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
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
          </div>
          <div className="shrink-0 border-t border-border bg-card p-4 pt-3">
            <nav aria-label="Passos do tutorial" className="mb-3 flex justify-center gap-1.5">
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
      </div>
    </div>,
    document.body,
  );
}