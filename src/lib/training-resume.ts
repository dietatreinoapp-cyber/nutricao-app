// Browser-only lifecycle installed after hydration; no browser globals at import time.
export type ScreenLock = { release: () => Promise<void> };
export type ScreenLockProvider = { request: (type: "screen") => Promise<ScreenLock> };

export function watchTrainingResume(options: {
  document: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
  window: Pick<Window, "addEventListener" | "removeEventListener">;
  wakeLock?: ScreenLockProvider;
  onResume: () => void;
}) {
  const { document, window, wakeLock, onResume } = options;
  let disposed = false;
  let suspended = document.visibilityState === "hidden";
  let lock: ScreenLock | null = null;
  let acquiring = false;
  const release = () => {
    const previous = lock;
    lock = null;
    if (previous) void previous.release().catch(() => {});
  };
  const acquire = async () => {
    if (disposed || acquiring || lock || !wakeLock || document.visibilityState !== "visible") return;
    acquiring = true;
    try {
      const next = await wakeLock.request("screen");
      if (disposed || document.visibilityState !== "visible") await next.release();
      else lock = next;
    } catch { /* Unsupported/denied wake locks must not prevent training. */ }
    finally { acquiring = false; }
  };
  const resume = () => {
    if (disposed || document.visibilityState !== "visible") return;
    void acquire();
    if (!suspended) return;
    suspended = false;
    onResume();
  };
  const visibility = () => {
    if (document.visibilityState === "hidden") { suspended = true; release(); }
    else resume();
  };
  const pageshow = (event: PageTransitionEvent) => {
    if (event.persisted) suspended = true;
    resume();
  };
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("focus", resume);
  window.addEventListener("pageshow", pageshow);
  void acquire();
  return () => {
    disposed = true;
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("focus", resume);
    window.removeEventListener("pageshow", pageshow);
    release();
  };
}