import { describe, expect, it } from "vitest";
import { dietStatus } from "./diet-validity";

const today = new Date(2026, 9, 16);
describe("validade do plano", () => {
  it("antes do início fica agendado", () => expect(dietStatus({ is_active: true, start_date: "2026-10-20", end_date: "2026-11-20" }, today)).toBe("agendado"));
  it("dentro do período fica ativo", () => expect(dietStatus({ is_active: true, start_date: "2026-10-16", end_date: "2026-10-16" }, today)).toBe("ativo"));
  it("após o fim fica vencido", () => expect(dietStatus({ is_active: true, start_date: "2026-09-01", end_date: "2026-10-15" }, today)).toBe("vencido"));
  it("inativado manualmente fica inativo", () => expect(dietStatus({ is_active: false, start_date: "2026-10-01", end_date: "2026-12-01" }, today)).toBe("inativo"));
});
