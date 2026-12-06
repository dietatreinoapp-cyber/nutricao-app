import { describe, expect, it } from "vitest";
import { DEFAULT_TRAINING_DIARY_URL, pickTrainingDiaryUrl } from "./partner-apps";

describe("pickTrainingDiaryUrl", () => {
  it("uses the production default when env is unset", () => {
    expect(pickTrainingDiaryUrl(undefined, { nonLocalDeployment: true })).toBe(DEFAULT_TRAINING_DIARY_URL);
  });

  it("honors an explicit production URL in any deployment", () => {
    expect(pickTrainingDiaryUrl("https://treino.example.com/", { nonLocalDeployment: true })).toBe(
      "https://treino.example.com",
    );
  });

  it("prefixes https when the env URL omits a scheme", () => {
    expect(pickTrainingDiaryUrl("treino.example.com/", { nonLocalDeployment: true })).toBe("https://treino.example.com");
  });

  it("replaces a localhost env with the production default on non-local deploys", () => {
    expect(pickTrainingDiaryUrl("http://localhost:8080", { nonLocalDeployment: true })).toBe(DEFAULT_TRAINING_DIARY_URL);
  });

  it("keeps localhost when the nutrition app runs locally", () => {
    expect(pickTrainingDiaryUrl("http://localhost:8080", { nonLocalDeployment: false })).toBe("http://localhost:8080");
  });
});