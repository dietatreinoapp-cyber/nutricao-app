import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Slide = { key: string; icon: string; label: string; content: ReactNode | ((pagination: ReactNode) => ReactNode) };

/** Horizontal swipeable panel with icon shortcuts on top and page dots below. */
export function DiaryCarousel({
  slides,
  onChange,
  onTabClick,
  activeKey,
  fluidSlides,
}: {
  slides: Slide[];
  onChange?: (key: string) => void;
  onTabClick?: (key: string) => void;
  activeKey?: string;
  /** Slides that grow with content (page scroll) instead of a fixed clipped viewport. */
  fluidSlides?: string[];
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const slideShare = slides.length ? 100 / slides.length : 100;
  const [active, setActiveRaw] = useState(0);
  const setActive = (i: number) => { setActiveRaw(i); onChange?.(slides[i]?.key ?? ""); };
  const go = (i: number) => setActive(Math.max(0, Math.min(slides.length - 1, i)));
  const [drag, setDrag] = useState(0);
  const touch = useRef<{ x: number; y: number; dir?: "x" | "y" } | null>(null);
  const [height, setHeight] = useState<number>();
  const activeSlideKey = slides[active]?.key ?? "";
  const fluidActive = fluidSlides?.includes(activeSlideKey) ?? false;
  useEffect(() => {
    if (!activeKey) return;
    const i = slides.findIndex((s) => s.key === activeKey);
    if (i >= 0 && i !== active) setActive(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to external key changes
  }, [activeKey]);
  useEffect(() => {
    if (fluidActive) {
      setHeight(undefined);
      return;
    }
    const slide = ref.current?.children[active] as HTMLElement | undefined;
    if (!slide) return;
    const update = () => setHeight(slide.offsetHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(slide);
    return () => ro.disconnect();
  }, [active, slides.length, fluidActive]);
  // Manual swipe: lock direction on first movement so vertical page scroll and horizontal paging never mix (iOS WebKit snapback fix).
  useEffect(() => {
    if (fluidActive) return;
    const el = ref.current?.parentElement;
    if (!el) return;
    const onMove = (e: TouchEvent) => {
      const t = touch.current; if (!t) return;
      const dx = e.touches[0]!.clientX - t.x, dy = e.touches[0]!.clientY - t.y;
      if (!t.dir && Math.abs(dx) + Math.abs(dy) > 8) t.dir = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (t.dir === "x") { e.preventDefault(); setDrag(dx); }
    };
    el.addEventListener("touchmove", onMove, { passive: false });
    return () => el.removeEventListener("touchmove", onMove);
  }, [fluidActive]);
  const onTouchStart = (e: React.TouchEvent) => { e.stopPropagation(); touch.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY }; };
  const onTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    const t = touch.current; touch.current = null;
    if (t?.dir === "x") {
      const w = viewportRef.current?.clientWidth ?? 300;
      if (drag < -w * 0.2) go(active + 1); else if (drag > w * 0.2) go(active - 1);
    }
    setDrag(0);
  };
  const pagination = (
    <div className="flex justify-center gap-1.5">
      {slides.map((s, i) => (
        <button key={s.key} type="button" aria-label={`Ir para ${s.label}`} onClick={() => go(i)}
          className={cn("h-2 rounded-full transition-all", i === active ? "w-6 bg-brand-ink" : "w-2 bg-[#dad3c6] dark:bg-[#2b2b2b]")} />
      ))}
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="mb-6 flex justify-center gap-3" role="tablist">
        {slides.map((s, i) => (
          <button key={s.key} type="button" role="tab" aria-selected={i === active} aria-label={s.label} title={s.label}
            data-tour={`${s.key}-tab`}
            onClick={() => { go(i); onTabClick?.(s.key); }}
            className={cn("rounded-full p-2.5 transition", i === active ? "bg-hero text-hero-foreground" : "text-brand-ink hover:bg-chip-active/50")}>
            <span aria-hidden className="icon-mask block h-9 w-9 shrink-0" style={{ maskImage: `url(${s.icon})`, WebkitMaskImage: `url(${s.icon})` }} />
          </button>
        ))}
      </div>
      <div
        ref={viewportRef}
        className={cn("min-w-0 overflow-x-hidden", fluidActive ? "overflow-y-visible" : "overflow-y-hidden")}
        style={fluidActive ? undefined : { height, transition: "height 200ms ease" }}
        {...(fluidActive
          ? {}
          : { onTouchStart, onTouchEnd, onTouchCancel: onTouchEnd })}
      >
        <div
          ref={ref}
          className="flex items-start"
          style={{
            width: `${slides.length * 100}%`,
            transform: `translateX(calc(${-active * slideShare}% + ${drag}px))`,
            transition: drag ? "none" : "transform 280ms ease",
          }}
        >
          {slides.map((s, i) => (
            <div
              key={s.key}
              className={cn(
                "relative min-w-0 shrink-0 grow-0 overflow-x-hidden",
                fluidActive && i !== active && "invisible",
              )}
              style={{ width: `${slideShare}%` }}
              aria-hidden={i !== active}
              // Keep off-screen tabs from stealing clicks (and leaking absolute UI).
              {...(i !== active ? { inert: true } : {})}
            >
              {typeof s.content === "function" ? s.content(i === active ? pagination : null) : s.content}
            </div>
          ))}
        </div>
      </div>
      {typeof slides[active]?.content !== "function" && pagination}
    </div>
  );
}
