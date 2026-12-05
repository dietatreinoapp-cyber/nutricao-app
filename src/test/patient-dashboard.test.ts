import { describe, expect, it } from "vitest";
import { accessStatus, feedbackDates, monthlyValue, nextDeadline, paymentStatus, reminderVisibleOn } from "@/lib/patient-dashboard";

describe("patient dashboard rules", () => {
  it("feedback dates are start + 15 and + 30 days", () => {
    expect(feedbackDates("2026-10-20")).toEqual({ feedback_15d_date: "2026-11-04", feedback_30d_date: "2026-11-19" });
  });
  it("payment: overdue, due within 7 days, or up to date", () => {
    expect(paymentStatus("2026-10-29", "2026-10-30")).toBe("em_atraso");
    expect(paymentStatus("2026-11-06", "2026-10-30")).toBe("a_vencer");
    expect(paymentStatus("2026-11-07", "2026-10-30")).toBe("em_dia");
  });
  it("deadline priority: FB 15d before FB 30d before plan end", () => {
    const p = { feedback_15d_date: "2026-11-01", feedback_30d_date: "2026-11-16", plan_end: "2026-11-03" };
    expect(nextDeadline(p, "2026-10-30")?.label).toBe("FB 15d em 2 dias");
    expect(nextDeadline(p, "2026-11-02")?.kind).toBe("fb30");
    expect(nextDeadline({ feedback_15d_date: "2026-10-30" }, "2026-10-30")?.label).toBe("FB 15d HOJE!");
  });
  it("access status", () => {
    expect(accessStatus(false, true)).toBe("pendente");
    expect(accessStatus(true, false)).toBe("inativo");
    expect(accessStatus(true, true)).toBe("ativo");
  });
  it("monthly value divides by cycle months", () => {
    expect(monthlyValue(600, "trimestral")).toBe(200);
  });
  it("recurring reminders show every N days", () => {
    expect(reminderVisibleOn({ show_on: "2026-10-01", repeat_days: 15 }, "2026-10-16")).toBe(true);
    expect(reminderVisibleOn({ show_on: "2026-10-01", repeat_days: 15 }, "2026-10-17")).toBe(false);
    expect(reminderVisibleOn({ show_on: "2026-10-01" }, "2026-10-16")).toBe(false);
    expect(reminderVisibleOn({ show_on: "2026-10-01", dismissed_on: "2026-10-01" }, "2026-10-01")).toBe(false);
    expect(reminderVisibleOn({ show_on: "2026-10-01", repeat_days: 15, dismissed_on: "2026-10-01" }, "2026-10-16")).toBe(false);
    expect(reminderVisibleOn({ show_on: "2026-10-01", dismissed_on: "2026-10-16" }, "2026-10-01")).toBe(true);
  });
});

import { accrualSchedule, attentionRank } from "@/lib/patient-dashboard";
describe("accrual and priority", () => {
  it("quarterly R$500 from Jan splits R$166,66 over Jan/Feb/Mar", () => {
    expect(accrualSchedule(500, "trimestral", "2026-01-01")).toEqual([
      { month: "2026-01", value: 166.66 }, { month: "2026-02", value: 166.66 }, { month: "2026-03", value: 166.66 },
    ]);
  });
  it("semiannual crosses the year", () => {
    expect(accrualSchedule(600, "semestral", "2026-11-10").map((s) => s.month)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04"]);
  });
  it("pending feedback ranks above expiring plan, which ranks above others", () => {
    const fb = attentionRank({ feedback_15d_date: "2026-11-08" }, "2026-11-08");
    const plan = attentionRank({ plan_end: "2026-11-12" }, "2026-11-08");
    const none = attentionRank({ plan_end: "2027-01-01" }, "2026-11-08");
    expect(fb).toBeLessThan(plan);
    expect(plan).toBeLessThan(none);
  });
});

import { listPriority } from "@/lib/patient-dashboard";
describe("listPriority", () => {
  const t = "2026-11-19";
  const base = { blocked: false, access: "ativo" as const, pay: "em_dia" as const };
  it("feedback urgente vem primeiro, mais urgente antes", () => {
    const a = listPriority({ ...base, feedback_15d_date: "2026-11-24" }, t);
    const b = listPriority({ ...base, feedback_15d_date: "2026-11-20" }, t);
    expect(a.tier).toBe(1); expect(b.days).toBeLessThan(a.days);
  });
  it("pagamento em atraso é prioridade 2", () => { expect(listPriority({ ...base, pay: "em_atraso" }, t).tier).toBe(2); });
  it("feedback urgente supera atraso", () => { expect(listPriority({ ...base, pay: "em_atraso", feedback_30d_date: t }, t).tier).toBe(1); });
  it("ativos regulares são prioridade 3", () => { expect(listPriority(base, t).tier).toBe(3); });
  it("bloqueados vão para o final", () => { expect(listPriority({ ...base, blocked: true, pay: "em_atraso", feedback_15d_date: t }, t).tier).toBe(5); });
});
