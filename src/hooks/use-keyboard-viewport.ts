import { useEffect, useState, type CSSProperties } from "react";

export function viewportDialogBounds(height: number, offsetTop: number) {
  return { top: offsetTop + height / 2, maxHeight: Math.max(0, height - 24) };
}

/** Keep food pickers inside the visible area above the mobile keyboard. */
export function useKeyboardViewport(open: boolean): CSSProperties | undefined {
  const [bounds, setBounds] = useState<ReturnType<typeof viewportDialogBounds>>();
  useEffect(() => {
    if (!open) { setBounds(undefined); return; }
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setBounds(viewportDialogBounds(viewport.height, viewport.offsetTop));
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [open]);
  return bounds;
}
