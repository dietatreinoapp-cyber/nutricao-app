import { afterEach, describe, expect, it, vi } from "vitest";
import { watchTrainingResume } from "./training-resume";

const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).forEach(stop => stop()); vi.restoreAllMocks(); });

function setup(withWakeLock = true) {
  let visibility: DocumentVisibilityState = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  const onResume = vi.fn();
  const release = vi.fn().mockResolvedValue(undefined);
  const request = vi.fn().mockResolvedValue({ release });
  const stop = watchTrainingResume({ document, window, onResume, ...(withWakeLock ? { wakeLock: { request } } : {}) });
  cleanups.push(stop);
  return { onResume, release, request, stop, setVisibility: (next: DocumentVisibilityState) => {
    visibility = next;
    document.dispatchEvent(new Event("visibilitychange"));
  } };
}

describe("training resume lifecycle", () => {
  it("requests a screen lock on open and releases it on close", async () => {
    const state = setup();
    await Promise.resolve();
    expect(state.request).toHaveBeenCalledWith("screen");
    expect(state.request).toHaveBeenCalledTimes(1);
    state.stop();
    expect(state.release).toHaveBeenCalledTimes(1);
  });
  it("renews access once after hiding even when focus also fires, and reacquires the screen lock", async () => {
    const state = setup();
    await Promise.resolve();
    window.dispatchEvent(new Event("focus"));
    expect(state.onResume).not.toHaveBeenCalled();
    state.setVisibility("hidden");
    expect(state.release).toHaveBeenCalledTimes(1);
    state.setVisibility("visible");
    window.dispatchEvent(new Event("focus"));
    await Promise.resolve();
    expect(state.onResume).toHaveBeenCalledTimes(1);
    expect(state.request).toHaveBeenCalledTimes(2);
  });
  it("still resumes without wake-lock support and stops listening when closed", () => {
    const state = setup(false);
    state.setVisibility("hidden");
    state.setVisibility("visible");
    expect(state.onResume).toHaveBeenCalledTimes(1);
    state.stop();
    state.setVisibility("hidden");
    state.setVisibility("visible");
    expect(state.onResume).toHaveBeenCalledTimes(1);
  });
  it("releases a pending lock that arrives after closing", async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const release = vi.fn().mockResolvedValue(undefined);
    let resolve: ((lock: { release: typeof release }) => void) | undefined;
    const pending = new Promise<{ release: typeof release }>(done => { resolve = done; });
    const stop = watchTrainingResume({ document, window, wakeLock: { request: () => pending }, onResume: vi.fn() });
    stop();
    resolve?.({ release });
    await pending;
    expect(release).toHaveBeenCalledTimes(1);
  });
  it("handles a denied wake lock without blocking reconnection", async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const request = vi.fn().mockRejectedValue(new Error("Denied"));
    const stop = watchTrainingResume({ document, window, wakeLock: { request }, onResume: vi.fn() });
    cleanups.push(stop);
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("focus"));
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
  });
});