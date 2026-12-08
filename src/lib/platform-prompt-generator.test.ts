import { describe, expect, it } from "vitest";
import { buildDiaryPrompt } from "./platform-prompt-generator";

describe("buildDiaryPrompt", () => {
  it("inclui arquivos, escopo e descrição", () => {
    const text = buildDiaryPrompt({
      appId: "nutricao",
      screenId: "diario",
      blockId: "macros-resumo",
      taskTypeId: "ajuste-visual",
      description: "Aumentar fonte dos macros.",
    });
    expect(text).toContain("@src/routes/_authenticated/aluno.index.tsx");
    expect(text).toContain("@src/components/DiaryWidgets.tsx");
    expect(text).toContain("SummaryPanel");
    expect(text).toContain("Aumentar fonte dos macros.");
    expect(text).toContain("**Tipo:** Ajuste Visual");
    expect(text).toContain("## Restrição negativa");
  });

  it("adiciona nota quando o app é Treino", () => {
    const text = buildDiaryPrompt({
      appId: "treino",
      screenId: "diario",
      blockId: "topo-fixo",
      taskTypeId: "correcao-bug",
      description: "",
    });
    expect(text).toContain("treino.dietaetreino.app.br");
  });
});