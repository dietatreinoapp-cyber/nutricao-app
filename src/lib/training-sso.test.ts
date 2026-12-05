import { describe, expect, it } from "vitest";
import { signTrainingToken, verifyTrainingToken } from "./training-sso";

describe("training SSO token", () => {
  it("accepts a fresh token signed with the shared secret", async () => {
    const t = await signTrainingToken("Aluno@Mail.com", "s3cret");
    expect((await verifyTrainingToken(t, "s3cret"))?.email).toBe("aluno@mail.com");
  });
  it("rejects a token signed with another secret", async () => {
    const t = await signTrainingToken("a@b.com", "s3cret");
    expect(await verifyTrainingToken(t, "other")).toBeNull();
  });
  it("rejects an expired token", async () => {
    const t = await signTrainingToken("a@b.com", "s3cret", Date.now() - 10 * 60_000);
    expect(await verifyTrainingToken(t, "s3cret")).toBeNull();
  });
});
