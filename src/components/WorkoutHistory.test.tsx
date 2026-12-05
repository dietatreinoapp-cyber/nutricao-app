import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkoutSheet } from "./WorkoutHistory";

const mocks = vi.hoisted(() => ({
  rows: [] as unknown[],
  updates: [] as Record<string, unknown>[],
  inserts: [] as Record<string, unknown>[],
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      // Builder mínimo do Supabase para exercitar leitura, edição e inclusão.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builder: any = {
        select: () => builder,
        eq: () => builder,
        in: () => builder,
        order: async () => ({ data: mocks.rows, error: null }),
        update: (value: Record<string, unknown>) => {
          mocks.updates.push(value);
          return builder;
        },
        insert: (value: Record<string, unknown>) => {
          mocks.inserts.push(value);
          return builder;
        },
        delete: () => builder,
        then: (resolve: (value: { data: null; error: null }) => unknown) =>
          Promise.resolve({ data: null, error: null }).then(resolve),
      };
      return builder;
    },
  },
}));

const strengthRow = {
  id: "forca-1",
  patient_id: "paciente-1",
  log_date: "2026-11-20",
  activity: "Musculação",
  minutes: 60,
  kcal: 480,
  met: 6,
  weight_kg: 80,
  source: "treino_app",
  external_id: "sessao-1",
  created_at: "2026-11-20T21:30:00.000Z",
  details: {
    kind: "strength",
    exercises: [{ name: "Supino", group: "Peito", sets: [{ kg: 40, reps: 10 }] }],
  },
};

const cardioRow = {
  ...strengthRow,
  id: "cardio-1",
  activity: "Esteira (plana, ritmo moderado)",
  minutes: 30,
  kcal: 152,
  met: 3.8,
  external_id: "sessao-1-cardio",
  details: { kind: "cardio", distance_km: 3 },
};

function renderSheet(onDateChange = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <WorkoutSheet
        patientId="paciente-1"
        date="2026-11-20"
        readOnly={false}
        onDateChange={onDateChange}
      />
    </QueryClientProvider>,
  );
  return onDateChange;
}

describe("Histórico de treinos", () => {
  beforeEach(() => {
    mocks.rows = [];
    mocks.updates = [];
    mocks.inserts = [];
  });
  afterEach(() => cleanup());

  it("agrupa os gastos e salva data, hora, séries, cardio e observações", async () => {
    mocks.rows = [strengthRow, cardioRow];
    const onDateChange = renderSheet();

    expect(await screen.findByText("Musculação - Gasto calórico estimado:")).toBeInTheDocument();
    expect(
      screen.getByText("Esteira (plana, ritmo moderado) - Gasto calórico estimado:"),
    ).toBeInTheDocument();
    expect(screen.getByText("632 kcal")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Editar treino Musculação" }));
    fireEvent.change(await screen.findByLabelText("Data e hora do treino"), {
      target: { value: "2026-11-21T18:45" },
    });
    fireEvent.change(screen.getByLabelText("Supino série 1 carga"), { target: { value: "42,5" } });
    fireEvent.change(screen.getByLabelText("Supino série 1 repetições"), {
      target: { value: "8" },
    });
    fireEvent.change(screen.getByLabelText("Observações gerais do treino"), {
      target: { value: "Boa recuperação" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(mocks.updates).toHaveLength(2));
    expect(mocks.updates[0]).toMatchObject({ log_date: "2026-11-21", minutes: 60, kcal: 480 });
    expect(mocks.updates[0]?.["created_at"]).toBe(new Date("2026-11-21T18:45").toISOString());
    expect(mocks.updates[0]?.["details"]).toMatchObject({
      note: "Boa recuperação",
      exercises: [{ name: "Supino", sets: [{ kg: 42.5, reps: 8 }] }],
    });
    expect(mocks.updates[1]).toMatchObject({
      log_date: "2026-11-21",
      activity: "Esteira (plana, ritmo moderado)",
      minutes: 30,
      kcal: 152,
    });
    expect(onDateChange).toHaveBeenCalledWith(new Date(2026, 10, 21));
  });

  it("acrescenta um cardio pós-treino e calcula suas calorias", async () => {
    mocks.rows = [strengthRow];
    renderSheet();

    fireEvent.click(await screen.findByRole("button", { name: "Editar treino Musculação" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar cardio pós-treino" }));
    fireEvent.change(screen.getByLabelText("Minutos do cardio 1"), { target: { value: "30" } });
    fireEvent.change(screen.getByLabelText("Distância do cardio 1"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(mocks.inserts).toHaveLength(1));
    expect(mocks.inserts[0]).toMatchObject({
      patient_id: "paciente-1",
      log_date: "2026-11-20",
      activity: "Esteira (plana, ritmo moderado)",
      met: 3.8,
      minutes: 30,
      weight_kg: 80,
      kcal: 152,
      external_id: "sessao-1-cardio",
    });
  });
});
