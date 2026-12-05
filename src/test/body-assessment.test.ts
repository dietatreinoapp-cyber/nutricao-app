import { describe, expect, it } from "vitest";
import { pollock7 } from "@/lib/body-assessment";

const folds = { peitoral: 10, axilar_media: 10, triceps: 10, subescapular: 10, abdominal: 10, suprailiaca: 10, coxa: 10 };

describe("pollock7", () => {
  it("calcula % de gordura masculino (soma 70mm, 30 anos)", () => {
    expect(pollock7(folds, 30, "M")).toBeCloseTo(10.2, 1);
  });
  it("retorna null quando falta uma dobra", () => {
    expect(pollock7({ ...folds, coxa: 0 }, 30, "M")).toBeNull();
  });
});
