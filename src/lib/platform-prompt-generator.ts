/** Browser-safe builder for Platform Admin “Gerador de Prompts” (Diário do aluno). */

export const PROMPT_APPS = [
  { id: "nutricao", label: "Nutrição", host: "dietaetreino.app.br" },
  { id: "treino", label: "Treino", host: "treino.dietaetreino.app.br" },
] as const;

export type PromptAppId = (typeof PROMPT_APPS)[number]["id"];

export const PROMPT_SCREENS = [{ id: "diario", label: "Diário", file: "aluno.index.tsx" }] as const;

export type PromptScreenId = (typeof PROMPT_SCREENS)[number]["id"];

export const PROMPT_TASK_TYPES = [
  { id: "ajuste-visual", label: "Ajuste Visual" },
  { id: "novo-recurso", label: "Novo Recurso" },
  { id: "correcao-bug", label: "Correção de Bug" },
  { id: "mover-remover", label: "Mover / Remover" },
] as const;

export type PromptTaskTypeId = (typeof PROMPT_TASK_TYPES)[number]["id"];

export const PROMPT_DIARY_BLOCKS = [
  {
    id: "topo-fixo",
    label: "Topo fixo (Data / Lembretes / Tutorial)",
    positive:
      "Cabeçalho de data (`data-tour=\"diary-date\"` em `Today`), componente `PatientReminders`, overlay de tutorial `PatientOnboardingAuto` / `SpotlightTour` (sem alterar o fluxo das demais áreas do Diário).",
    negative:
      "Carrossel (`DiaryCarousel`), slides (macros, água, treino, peso, histórico), `DiaryWeightCard`, `DiaryStudentPanels`, bloco inferior `tab === \"macros\"` (refeições), gráficos de água fora do slide, modais de check-in semanal, layout autenticado global (menu inferior, header do aluno).",
  },
  {
    id: "macros-resumo",
    label: "Aba Macros (Resumo superior)",
    positive: "Slide `macros` do `DiaryCarousel`: componente `SummaryPanel` (`DiaryWidgets`) — anéis/barras de calorias e macros do dia.",
    negative:
      "Ícones do carrossel de outras abas, conteúdo dos slides água/treino/peso/histórico, bloco inferior de refeições (`tab === \"macros\"`), `DiaryWeightCard`, `DiaryStudentPanels`, `PatientReminders`, cabeçalho de data.",
  },
  {
    id: "macros-refeicoes",
    label: "Aba Macros (Refeições e extras)",
    positive:
      "Bloco renderizado apenas com `tab === \"macros\"` abaixo do carrossel: `FullDietToggle`, `Accordion` de refeições com `MealCheckIn`, `Observações gerais` da dieta, `ExtraMealLogs` (e helpers locais `MealMacroLine` no mesmo arquivo).",
    negative:
      "Slide `SummaryPanel` no carrossel, outras abas do carrossel, `DiaryWeightCard`, `DiaryStudentPanels`, `WaterHistoryChart`, `PatientReminders`, cabeçalho de data, tutorial.",
  },
  {
    id: "agua",
    label: "Aba Água",
    positive:
      "Slide `agua`: `HydrationCard` e `WaterGoal`; com `tab === \"agua\"` também `WaterHistoryChart` e `WaterQuickAmountEditor` (`DiaryWidgets`).",
    negative:
      "Slides macros/treino/peso/histórico, bloco de refeições (`macros`), `DiaryWeightCard`, `DiaryStudentPanels`, lembretes, data, check-in.",
  },
  {
    id: "treinos",
    label: "Aba Treinos",
    positive: "Slide `treino` do carrossel: `WorkoutSection` (`DiaryWidgets`) — resumo semanal, ficha embutida ou registro manual conforme `service_type`.",
    negative:
      "Demais slides do carrossel, painéis fixos inferiores, refeições, água, peso, histórico, cabeçalho e lembretes.",
  },
  {
    id: "peso",
    label: "Aba Peso",
    positive:
      "Slide `peso`: `WeeklyMetasCard` → `MetasCard`, `WeightGoal`, paginação do carrossel nesse slide, `WeightChart`.",
    negative:
      "Slide `macros`/`SummaryPanel`, refeições, água, treino, histórico, `DiaryWeightCard` (card fixo abaixo do carrossel), `DiaryStudentPanels`.",
  },
  {
    id: "historico",
    label: "Aba Histórico",
    positive: "Slide `historico`: `DiaryHistoryCalendar` e paginação repassada pelo carrossel.",
    negative: "Outros slides, painéis Metas/Diretrizes/Progressão, refeições, cards fixos de peso rápido, lembretes, tutorial.",
  },
  {
    id: "paineis-fixos",
    label: "Painéis fixos inferiores",
    positive:
      "`DiaryWeightCard` (registro rápido de peso) e `DiaryStudentPanels` (`DiaryCollapsiblePanel`: Metas, Diretrizes, Progressão) — sempre abaixo do carrossel quando há `patient`.",
    negative:
      "Conteúdo interno dos slides do `DiaryCarousel`, bloco `tab === \"macros\"` de refeições, `WaterHistoryChart`, cabeçalho de data, `PatientReminders`, onboarding.",
  },
] as const;

export type PromptDiaryBlockId = (typeof PROMPT_DIARY_BLOCKS)[number]["id"];

const FILE_TARGETS = [
  "@src/routes/_authenticated/aluno.index.tsx",
  "@src/components/DiaryWidgets.tsx",
] as const;

export type PromptGeneratorInput = {
  appId: PromptAppId;
  screenId: PromptScreenId;
  blockId: PromptDiaryBlockId;
  taskTypeId: PromptTaskTypeId;
  description: string;
  /** Imagem anexada na UI (o binário não entra no texto; apenas a seção de referência). */
  hasVisualReference?: boolean;
  visualReferenceFocus?: string;
};

export function buildDiaryPrompt(input: PromptGeneratorInput): string {
  const app = PROMPT_APPS.find((a) => a.id === input.appId) ?? PROMPT_APPS[0];
  const screen = PROMPT_SCREENS.find((s) => s.id === input.screenId) ?? PROMPT_SCREENS[0];
  const block = PROMPT_DIARY_BLOCKS.find((b) => b.id === input.blockId) ?? PROMPT_DIARY_BLOCKS[0];
  const task = PROMPT_TASK_TYPES.find((t) => t.id === input.taskTypeId) ?? PROMPT_TASK_TYPES[0];
  const detail = input.description.trim() || "(descreva a alteração no campo acima)";

  const lines = [
    "## Contexto",
    `- **App:** ${app.label} (\`${app.host}\`)`,
    `- **Tela:** ${screen.label} (\`${screen.file}\`)`,
    `- **Bloco alvo:** ${block.label}`,
    ...(input.appId === "treino"
      ? [
          "",
          "> **Nota:** app publicado em `treino.dietaetreino.app.br`. Se a mudança for só no app de treino, localize os arquivos equivalentes no repositório do treino. Os paths abaixo referem-se ao Diário deste app de nutrição.",
        ]
      : []),
    "",
    "## Arquivos alvo",
    ...FILE_TARGETS.map((f) => `- ${f}`),
    "",
    "## Escopo positivo",
    `Trabalhe **somente** em: ${block.positive}`,
    "",
    "## Restrição negativa",
    `**Não** altere, reordene, estilize nem adicione UI fora deste escopo. Em especial, evite tocar em: ${block.negative}`,
    "",
    "## Ação solicitada",
    `**Tipo:** ${task.label}`,
    "",
    detail,
  ];

  const focus = input.visualReferenceFocus?.trim();
  if (input.hasVisualReference || focus) {
    lines.push(
      "",
      "## Referência visual",
      "- Analise o print anexado junto a este prompt como referência exata do layout ou bug descrito acima.",
    );
    if (focus) lines.push(`- Foco no print: ${focus}`);
  }

  return lines.join("\n");
}