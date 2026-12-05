import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { SubstituteDialog } from "./SubstituteDialog";

vi.mock("@/lib/foods-api", () => ({ fetchAllFoods: async () => [{ id: "banana", name: "Banana", kcal: 100, carbs: 20, protein: 2, fat: 1, fiber: 3 }] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
afterEach(cleanup);
it("confirms quantity, closes the controlled picker and reopens without stale quantity", async () => {
  const pick = vi.fn();
  function ControlledPicker() {
    const [open, setOpen] = useState(true);
    return <SubstituteDialog open={open} onOpenChange={setOpen} onPick={pick} label="Adicionar alimento" />;
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ControlledPicker /></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Adicionar Banana" }));
  const input = screen.getByDisplayValue("100");
  fireEvent.change(input, { target: { value: "150" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({ id: "banana" }), 150);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Adicionar alimento" }));
  fireEvent.click(await screen.findByRole("button", { name: "Adicionar Banana" }));
  expect(screen.getByDisplayValue("100")).toBeInTheDocument();
});
