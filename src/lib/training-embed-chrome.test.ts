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
    ).toEqual({ kind: "workoutActive", workoutActive: true });
    expect(
      parseTrainingEmbedChromeMessage(
        { source: TRAINING_EMBED_CHROME_SOURCE, workoutActive: false },
        allowed,
        allowed,
      ),
    ).toEqual({ kind: "workoutActive", workoutActive: false });
  });

  it("accepts workout logged signals from the training origin", () => {
    expect(
      parseTrainingEmbedChromeMessage(
        { source: TRAINING_EMBED_CHROME_SOURCE, workoutLogged: true },
        allowed,
        allowed,
      ),
    ).toEqual({ kind: "workoutLogged" });
  });

  it("accepts zoom reset requests from the training origin", () => {
    expect(
      parseTrainingEmbedChromeMessage(
        { source: TRAINING_EMBED_CHROME_SOURCE, resetInputZoom: true },
        allowed,
        allowed,
      ),
    ).toEqual({ kind: "resetInputZoom" });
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