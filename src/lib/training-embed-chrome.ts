/** postMessage contract: training iframe tells the nutrition shell to hide chrome during an active workout. */

export const TRAINING_EMBED_CHROME_SOURCE = "ccg-training-embed-chrome" as const;

export type TrainingEmbedChromeMessage = {
  source: typeof TRAINING_EMBED_CHROME_SOURCE;
  workoutActive: boolean;
};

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
): boolean | null {
  if (!allowedTrainingOrigin || eventOrigin !== allowedTrainingOrigin) return null;
  if (
    typeof data !== "object" ||
    data === null ||
    (data as TrainingEmbedChromeMessage).source !== TRAINING_EMBED_CHROME_SOURCE ||
    typeof (data as TrainingEmbedChromeMessage).workoutActive !== "boolean"
  ) {
    return null;
  }
  return (data as TrainingEmbedChromeMessage).workoutActive;
}

export function watchTrainingEmbedChrome(options: {
  window: Pick<Window, "addEventListener" | "removeEventListener">;
  allowedTrainingOrigin: string;
  onActiveChange: (workoutActive: boolean) => void;
}) {
  const { window, allowedTrainingOrigin, onActiveChange } = options;
  const onMessage = (event: MessageEvent) => {
    const active = parseTrainingEmbedChromeMessage(event.data, event.origin, allowedTrainingOrigin);
    if (active === null) return;
    onActiveChange(active);
  };
  window.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener("message", onMessage);
    onActiveChange(false);
  };
}