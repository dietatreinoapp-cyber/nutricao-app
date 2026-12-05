import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MealCheckIn } from "./DiaryWidgets";
import { mealOptionItems, validMealOptionName, type LogItem } from "@/lib/diary-log";

const mocks = vi.hoisted(() => ({ rows: [] as { id: string; name: string; items: unknown; position: number }[], insert: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({
  select: () => ({ eq: () => ({ eq: () => ({ order: async () => ({ data: mocks.rows, error: null }) }) }) }),
  insert: mocks.insert,
}) } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/branded-foods.functions", () => ({ searchBrandedFoods: vi.fn() }));
vi.mock("@/lib/meal-photo.functions", () => ({ analyzeMealAudio: vi.fn(), analyzeMealPhoto: vi.fn() }));
vi.mock("@/components/TrainingSheetEmbed", () => ({ TrainingSheetEmbed: () => null }));
vi.mock("@/components/RecipeContribution", () => ({ RecipeContribution: () => null }));
vi.mock("@/components/SubstituteDialog", () => ({ SubstituteDialog: ({ open, onOpenChange, onPick }: { open?: boolean; onOpenChange?: (open: boolean) => void; onPick: (food: unknown, grams: number) => void }) => open ? <button onClick={() => { onPick({ id: "banana", name: "Banana", kcal: 100, carbs: 20, protein: 2, fat: 1, fiber: 3 }, 150); onOpenChange?.(false); }}>Selecionar banana 150g</button> : null }));

const meal = { id: "meal", name: "Café da manhã", meal_items: [{ foods: { id: "original", name: "Pão original", kcal: 200, carbs: 40, protein: 5, fat: 2, fiber: 3 }, grams: 100 }], options: [] };
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MealCheckIn patientId="patient" date="2026-11-27" meal={meal} /></QueryClientProvider>);
}
beforeEach(() => {
  mocks.rows = [];
  mocks.insert.mockImplementation(async (row: { name: string; items: unknown; position: number }) => { mocks.rows.push({ id: "saved", ...row }); return { error: null }; });
});
afterEach(() => { cleanup(); mocks.insert.mockReset(); });

describe("nova opção de refeição", () => {
  it("starts empty, opens the picker, saves only new foods and reuses the option on another day", async () => {
    const first = mount();
    fireEvent.click(screen.getByRole("button", { name: "Substituir refeição" }));
    fireEvent.click(await screen.findByRole("button", { name: "Nova opção" }));
    expect(screen.queryByText("Pão original")).toBeNull();
    expect(mocks.insert).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Selecionar banana 150g" }));
    expect(screen.getByRole("textbox", { name: "Gramas de Banana" })).toHaveValue("150");
    expect(screen.getByText(/Banana: 150 kcal/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Registrar nova opção" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nome da refeição" }), { target: { value: "Frutas da manhã" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar opção" }));
    await waitFor(() => expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ patient_id: "patient", meal_id: "meal", name: "Frutas da manhã", items: [expect.objectContaining({ food_id: "banana", grams: 150, kcal: 150 })] })));
    await screen.findByRole("button", { name: "Nova opção" });
    first.unmount();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MealCheckIn patientId="patient" date="2026-11-28" meal={meal} /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Substituir refeição" }));
    fireEvent.click(await screen.findByRole("button", { name: /Opção 1 - Frutas da manhã/ }));
    expect(screen.queryByText("Pão original")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Gramas de Banana" })).toHaveValue("150");
    expect(meal.meal_items[0]?.foods.name).toBe("Pão original");
  });
  it("rejects blank or overlong names and permits a 60-character name", () => {
    expect(validMealOptionName("  ")).toBe(false);
    expect(validMealOptionName("a".repeat(60))).toBe(true);
    expect(validMealOptionName("a".repeat(61))).toBe(false);
  });
  it("excludes omitted original foods and removes prescription metadata", () => {
    const item: LogItem = { food_id: "banana", name: "Banana", grams: 150, kcal: 150, carbs: 30, protein: 3, fat: 1.5, fiber: 4.5, planned_grams: 100, replaces: "Pão" };
    expect(mealOptionItems([{ ...item, food_id: "original", omitted: true }, item])).toEqual([{ food_id: "banana", name: "Banana", grams: 150, kcal: 150, carbs: 30, protein: 3, fat: 1.5, fiber: 4.5 }]);
  });
});
