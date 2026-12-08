import { describe, expect, it } from "vitest";
import { checkinSnoozeKey, hasUnreadNotices, openNotices, readNoticesToClear, type PatientNotice } from "./patient-notifications";

const notice = (overrides: Partial<PatientNotice> = {}): PatientNotice => ({ id: "notice", kind: "reminder", title: "", message: "", available_at: "2026-11-14T00:00:00Z", read_at: null, resolved_at: null, week_date: null, diet_id: null, ...overrides });
const now = Date.parse("2026-11-14T01:00:00Z");
describe("avisos do paciente", () => {
  it("aviso não visualizado acende o indicador", () => expect(hasUnreadNotices([notice()], now)).toBe(true));
  it("aviso visualizado apaga o indicador", () => expect(hasUnreadNotices([notice({ read_at: "2026-11-14T00:30:00Z" })], now)).toBe(false));
  it("só avisos já lidos entram na limpeza", () => {
    expect(readNoticesToClear([notice(), notice({ read_at: "2026-11-14T00:30:00Z" })], now)).toHaveLength(1);
    expect(readNoticesToClear([notice()], now)).toHaveLength(0);
  });
  it("não antecipa um lembrete agendado", () => expect(openNotices([notice({ available_at: "2026-11-15T00:00:00Z" })], now)).toHaveLength(0));
  it("check-in adiado continua disponível após visualização", () => expect(openNotices([notice({ kind: "checkin", read_at: "2026-11-14T00:30:00Z" })], now)).toHaveLength(1));
  it("check-in respondido sai das pendências", () => expect(openNotices([notice({ kind: "checkin", resolved_at: "2026-11-14T00:30:00Z" })], now)).toHaveLength(0));
  it("adiamento é isolado por paciente e semana", () => {
    expect(checkinSnoozeKey("a", "2026-11-09")).not.toBe(checkinSnoozeKey("b", "2026-11-09"));
    expect(checkinSnoozeKey("a", "2026-11-09")).not.toBe(checkinSnoozeKey("a", "2026-11-16"));
  });
});