import { describe, expect, it } from "vitest";
import { dedupeNotices, duplicateIds, splitNotices, type ProNotice } from "@/lib/pro-notifications";

const n = (id: string, over: Partial<ProNotice> = {}): ProNotice => ({ id, kind: "workout", title: "Treino registrado", message: "Ana registrou Musculação (60 min, 400 kcal).", read_at: null, created_at: "2026-11-23T10:00:00Z", patient_id: "p1", ...over });

describe("notificações do treinador", () => {
  it("o mesmo treino no mesmo dia aparece uma vez só", () => {
    expect(dedupeNotices([n("a"), n("b", { created_at: "2026-11-23T10:00:05Z" })])).toHaveLength(1);
  });
  it("marcar como lida alcança todas as cópias do evento", () => {
    const list = [n("a"), n("b", { created_at: "2026-11-23T11:00:00Z" })];
    expect(duplicateIds(list, list[0]!).sort()).toEqual(["a", "b"]);
  });
  it("notificação vista sai da lista ativa e vai para o histórico", () => {
    const s = splitNotices([n("a", { read_at: "2026-11-23T12:00:00Z" }), n("c", { kind: "weight", message: "Peso" })], null);
    expect(s.active.map((x) => x.id)).toEqual(["c"]);
    expect(s.history.map((x) => x.id)).toEqual(["a"]);
  });
  it("limpar vistas remove do histórico as lidas antes da limpeza", () => {
    const s = splitNotices([n("a", { read_at: "2026-11-23T12:00:00Z" })], "2026-11-23T13:00:00Z");
    expect(s.history).toHaveLength(0);
  });
});
