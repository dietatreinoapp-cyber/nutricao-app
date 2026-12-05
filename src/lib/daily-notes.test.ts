import { describe, expect, it } from "vitest";
import { canAddDailyNote, canEditDailyNote } from "./daily-notes";

describe("notas do dia", () => {
  it("permite até 10 notas por dia", () => {
    expect(canAddDailyNote(9)).toBe(true);
    expect(canAddDailyNote(10)).toBe(false);
  });
  it("edição/exclusão disponível por até 48h", () => {
    const created = "2026-11-25T12:00:00Z";
    expect(canEditDailyNote(created, Date.parse("2026-11-27T11:59:00Z"))).toBe(true);
    expect(canEditDailyNote(created, Date.parse("2026-11-27T12:01:00Z"))).toBe(false);
  });
});
