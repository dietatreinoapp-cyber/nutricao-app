import { describe, expect, it } from "vitest";
import { parseTrainingEmbedChromeMessage, TRAINING_EMBED_CHROME_SOURCE } from "./training-embed-chrome";

describe("parseTrainingEmbedChromeMessage", () => {
  const allowed = "https://treino.example.com";

  it("accepts workout active toggles from the training origin", () => {
    expect(
      parseTrainingEmbedChromeMessage(
        { source: TRAINING_EMBED_CHROME_SOURCE, workoutActive: true },
        allowed,
        allowed,
      ),
    ).toBe(true);
    expect(
      parseTrainingEmbedChromeMessage(
        { source: TRAINING_EMBED_CHROME_SOURCE, workoutActive: false },
        allowed,
        allowed,
      ),
    ).toBe(false);
  });

  it("ignores other origins and payloads", () => {
    expect(
      parseTrainingEmbedChromeMessage(
        { source: TRAINING_EMBED_CHROME_SOURCE, workoutActive: true },
        "https://evil.example",
        allowed,
      ),
    ).toBeNull();
    expect(parseTrainingEmbedChromeMessage({ foo: 1 }, allowed, allowed)).toBeNull();
  });
});