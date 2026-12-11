/** postMessage contract: training iframe tells the nutrition shell to hide chrome during an active workout. */

export const TRAINING_EMBED_CHROME_SOURCE = "ccg-training-embed-chrome" as const;

export type TrainingEmbedChromeMessage =
  | { source: typeof TRAINING_EMBED_CHROME_SOURCE; workoutActive: boolean }
  | { source: typeof TRAINING_EMBED_CHROME_SOURCE; resetInputZoom: true }
  | { source: typeof TRAINING_EMBED_CHROME_SOURCE; workoutLogged: true };

export type ParsedTrainingEmbedChromeMessage =
  | { kind: "workoutActive"; workoutActive: boolean }
  | { kind: "resetInputZoom" }
  | { kind: "workoutLogged" };

export function originFromPartnerUrl(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

export function parseTrainingEmbedChromeMessage(
  data: unknown,
  eventOrigin: string,
  allowedTrainingOrigin: string,
): ParsedTrainingEmbedChromeMessage | null {
  if (!allowedTrainingOrigin || eventOrigin !== allowedTrainingOrigin) return null;
  if (typeof data !== "object" || data === null) return null;
  const message = data as TrainingEmbedChromeMessage;
  if (message.source !== TRAINING_EMBED_CHROME_SOURCE) return null;
  if ("resetInputZoom" in message && message.resetInputZoom === true) {
    return { kind: "resetInputZoom" };
  }
  if ("workoutLogged" in message && message.workoutLogged === true) {
    return { kind: "workoutLogged" };
  }
  if (typeof message.workoutActive === "boolean") {
    return { kind: "workoutActive", workoutActive: message.workoutActive };
  }
  return null;
}

export function watchTrainingEmbedChrome(options: {
  window: Pick<Window, "addEventListener" | "removeEventListener">;
  allowedTrainingOrigin: string;
  onActiveChange: (workoutActive: boolean) => void;
  onResetInputZoom?: () => void;
}) {
  const { window, allowedTrainingOrigin, onActiveChange, onResetInputZoom } = options;
  const onMessage = (event: MessageEvent) => {
    const parsed = parseTrainingEmbedChromeMessage(event.data, event.origin, allowedTrainingOrigin);
    if (!parsed) return;
    if (parsed.kind === "workoutActive") onActiveChange(parsed.workoutActive);
    else onResetInputZoom?.();
  };
  window.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener("message", onMessage);
    onActiveChange(false);
  };
}