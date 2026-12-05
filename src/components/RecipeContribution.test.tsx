import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecipeContribution } from "./RecipeContribution";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), recipe: vi.fn(), ingredients: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: mocks.getUser }, from: mocks.from } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
beforeEach(() => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "signed-in-patient" } } });
  mocks.recipe.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "my-recipe" }, error: null }) }) });
  mocks.ingredients.mockResolvedValue({ error: null });
  mocks.from.mockImplementation((table: string) => {
    if (table === "snack_options") return { insert: mocks.recipe };
    if (table === "snack_option_items") return { insert: mocks.ingredients };
    throw new Error(`Unexpected permission/approval request: ${table}`);
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function mount() {
  render(<QueryClientProvider client={new QueryClient()}><RecipeContribution patientId="patient-with-old-disabled-permission" items={[
    { food_id: "11111111-1111-1111-1111-111111111111", name: "Banana", grams: 150, kcal: 150, carbs: 30, protein: 3, fat: 1, fiber: 4 },
  ]} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Registrar item/receita" }));
  fireEvent.change(screen.getByPlaceholderText("Ex.: Crepioca de frango"), { target: { value: "Minha receita" } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
}

describe("receitas próprias sem aprovação", () => {
  it("creates a personal recipe with authenticated ownership without reading a permission flag or sending a suggestion", async () => {
    mount();
    await waitFor(() => expect(mocks.ingredients).toHaveBeenCalledWith([
      { snack_id: "my-recipe", food_id: "11111111-1111-1111-1111-111111111111", grams: 150, position: 0 },
    ]));
    expect(mocks.recipe).toHaveBeenCalledWith(expect.objectContaining({ name: "Minha receita", category: "Minhas receitas", created_by: "signed-in-patient" }));
    expect(mocks.from.mock.calls.map(call => call[0])).toEqual(["snack_options", "snack_option_items"]);
  });
  it("does not create a recipe without a signed-in account", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });
    mount();
    await waitFor(() => expect(mocks.getUser).toHaveBeenCalled());
    expect(mocks.recipe).not.toHaveBeenCalled();
    expect(mocks.ingredients).not.toHaveBeenCalled();
  });
});