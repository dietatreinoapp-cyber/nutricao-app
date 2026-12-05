import { describe, expect, it } from "vitest";
import { billedInMonth, buildInstallments, chargeNeedsAttention, financialRenewalStats, hasPendingCharge, initialChargeStatus, openChargesTotal, receivedInMonth, revenueNext30Days, validatePatientReference, validatePlan, whatsappLink } from "./billing";

describe("billing", () => {
  it("splits R$ 1.200 in 6x of R$ 200 monthly from start", () => {
    const r = buildInstallments(1200, 6, "2026-11-11", "pix");
    expect(r.map((x) => x.amount)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(r.map((x) => x.due_date).slice(0, 3)).toEqual(["2026-11-11", "2026-12-11", "2027-01-11"]);
  });
  it("last installment absorbs cents", () => {
    expect(buildInstallments(100, 3, "2026-01-31", "pix").map((x) => x.amount)).toEqual([33.33, 33.33, 33.34]);
    expect(buildInstallments(100, 3, "2026-01-31", "pix")[1]!.due_date).toBe("2026-02-28");
  });
  it("credit card is billed, pix waits", () => {
    expect(initialChargeStatus("credito")).toBe("faturado");
    expect(initialChargeStatus("pix")).toBe("a_faturar");
    expect(initialChargeStatus("boleto")).toBe("a_faturar");
  });
  it("attention and pending rules", () => {
    expect(chargeNeedsAttention({ status: "a_faturar", due_date: "2026-11-11" }, "2026-11-11")).toBe(true);
    expect(chargeNeedsAttention({ status: "a_faturar", due_date: "2026-11-11", snoozed_until: "2026-11-12" }, "2026-11-11")).toBe(false);
    expect(chargeNeedsAttention({ status: "faturado", due_date: "2026-11-01" }, "2026-11-11")).toBe(false);
    expect(hasPendingCharge([{ status: "a_faturar", due_date: "2026-11-12" }], "2026-11-11")).toBe(false);
  });
  it("requires start, end, value and service", () => {
    const ok = { plan_start_date: "2026-11-01", plan_end_date: "2027-04-30", plan_price: "1200", service_type: "dieta" };
    expect(validatePlan(ok)).toBeNull();
    expect(validatePlan({ ...ok, plan_end_date: "" })).not.toBeNull();
    expect(validatePlan({ ...ok, plan_price: "0" })).not.toBeNull();
  });
  it("adds Brazil code to WhatsApp", () => {
    expect(whatsappLink("(51) 99999-0000", "oi")).toBe("https://wa.me/5551999990000?text=oi");
  });
});

import { leadDueToday } from "./billing";
describe("leads", () => {
  it("reminds open leads due today or earlier", () => {
    expect(leadDueToday({ status: "novo", next_contact_date: "2026-11-11" }, "2026-11-11")).toBe(true);
    expect(leadDueToday({ status: "em_contato", next_contact_date: "2026-11-12" }, "2026-11-11")).toBe(false);
    expect(leadDueToday({ status: "fechou", next_contact_date: "2026-11-01" }, "2026-11-11")).toBe(false);
  });
});

describe("central financeira", () => {
  const charges = [
    { patient_id: "a", due_date: "2026-01-01", paid_on: "2026-01-02", amount: 400, status: "recebido" },
    { patient_id: "a", due_date: "2026-02-01", paid_on: null, amount: 400, status: "faturado" },
    { patient_id: "a", due_date: "2026-03-01", paid_on: null, amount: 400, status: "a_faturar" },
  ];
  it("aloca cada parcela ao próprio mês sem inflar janeiro com o plano cheio", () => {
    expect(billedInMonth(charges, "2026-01")).toBe(400);
    expect(billedInMonth(charges, "2026-02")).toBe(400);
    expect(billedInMonth(charges, "2026-03")).toBe(0);
  });
  it("usa a data real de recebimento e mantém cartão pela competência", () => {
    expect(receivedInMonth(charges, "2026-01")).toBe(400);
    expect(receivedInMonth(charges, "2026-02")).toBe(400);
    expect(receivedInMonth(charges, "2026-03")).toBe(0);
  });
  it("separa valores em aberto e previsão de 30 dias", () => {
    expect(openChargesTotal(charges)).toBe(400);
    expect(revenueNext30Days(charges, "2026-02-15")).toBe(400);
    expect(revenueNext30Days(charges, "2026-03-02")).toBe(0);
  });
  it("conta renovações consecutivas sem apagar ciclos anteriores", () => {
    const stats = financialRenewalStats([
      { id: "1", patient_id: "a", start_date: "2026-01-01", end_date: "2026-03-31" },
      { id: "2", patient_id: "a", start_date: "2026-04-01", end_date: "2026-06-30" },
      { id: "3", patient_id: "b", start_date: "2026-01-01", end_date: "2026-03-31" },
    ], "2026-05-01");
    expect(stats.renewalRate).toBe(1 / 2);
    expect(stats.retentionRate).toBe(1 / 2);
    expect(stats.renewedCycles).toBe(1);
    expect(financialRenewalStats([
      { id: "1", patient_id: "a", start_date: "2026-01-01", end_date: "2026-03-31" },
      { id: "2", patient_id: "a", start_date: "2026-04-01", end_date: "2026-06-30" },
    ], "2026-07-01").retentionRate).toBe(0);
  });
  it("mantém serviço e valor de referência obrigatórios no cadastro, sem exigir cobrança", () => {
    expect(validatePatientReference({ service_type: "dieta", plan_price: "1200" })).toBeNull();
    expect(validatePatientReference({ service_type: "dieta", plan_price: "" })).not.toBeNull();
  });
});
