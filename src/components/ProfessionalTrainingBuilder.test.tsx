import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyTrainingDraft, emptyTrainingExercise } from "@/lib/training-builder";
import { ProfessionalTrainingBuilder } from "./ProfessionalTrainingBuilder";

const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => generate }));
vi.mock("@/lib/training-builder.functions", () => ({
  generateTrainingDraft: vi.fn(),
  publishTrainingSheet: vi.fn(),
  listTrainingAppSheets: vi.fn(),
  listTrainingAppExercises: vi.fn(),
}));
vi.mock("@/components/TrainingLibraryPanels", () => ({ TrainingLibraryPanels: () => null }));
function mount() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><ProfessionalTrainingBuilder patients={[]} tab="criacao" /></QueryClientProvider>);
}
describe("Training creation flow", () => {
  beforeEach(() => { generate.mockReset(); });
  it("adds an empty exercise, edits its prescription and duplicates the day", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar exercício" }));
    const name = screen.getByRole("textbox", { name: "Nome do exercício" });
    expect(name).toHaveValue("");
    fireEvent.change(name, { target: { value: "Supino inclinado" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Repetições / metas por série" }), { target: { value: "8-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Duplicar treino" }));
    expect(screen.getByRole("textbox", { name: "Nome do exercício" })).toHaveValue("Supino inclinado");
    expect(screen.getByRole("textbox", { name: "Repetições / metas por série" })).toHaveValue("8-10");
  });
  it("requires review before applying the generated sheet", async () => {
    const draft = emptyTrainingDraft();
    draft.name = "Treino gerado";
    const day = draft.days[0];
    if (!day) throw new Error("Missing day");
    day.exercises = [{ ...emptyTrainingExercise(), name: "Puxada frontal", sets: "3", reps: "10-12" }];
    generate.mockResolvedValue({ draft, error: null });
    mount();
    fireEvent.change(screen.getByLabelText("Nome da ficha"), { target: { value: "Original" } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar ficha por texto" }));
    fireEvent.change(screen.getByLabelText("Texto da prescrição"), { target: { value: "Treino A: puxada frontal 3 séries de 10-12 repetições" } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar prévia" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Aplicar ao rascunho" })).toBeInTheDocument());
    expect(screen.getByLabelText("Nome da ficha")).toHaveValue("Original");
    expect(within(screen.getByRole("dialog")).getByText("Treino gerado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar ao rascunho" }));
    expect(screen.getByLabelText("Nome da ficha")).toHaveValue("Treino gerado");
    expect(screen.getByLabelText("Nome do exercício")).toHaveValue("Puxada frontal");
    expect(generate).toHaveBeenCalledTimes(1);
  });
  it("preserves the text on a failed generation", async () => {
    generate.mockResolvedValue({ draft: null, error: "Não foi possível gerar agora." });
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Gerar ficha por texto" }));
    const text = "Treino A: supino reto 3x10";
    fireEvent.change(screen.getByLabelText("Texto da prescrição"), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar prévia" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByLabelText("Texto da prescrição")).toHaveValue(text);
  });
});