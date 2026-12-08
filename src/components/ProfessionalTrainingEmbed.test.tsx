import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfessionalTrainingEmbed } from "./ProfessionalTrainingEmbed";

const { issue } = vi.hoisted(() => ({ issue: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => issue }));
vi.mock("@/lib/training-sso.functions", () => ({ createTrainingTrainerLoginToken: vi.fn() }));
vi.mock("@/lib/partner-apps", () => ({
  TRAINING_DIARY_URL: "http://training.test",
  resolveNutritionAppOrigin: () => "http://nutrition.test",
}));
vi.mock("@/lib/training-resume", () => ({ watchTrainingResume: () => () => undefined }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

describe("ProfessionalTrainingEmbed", () => {
  beforeEach(() => {
    issue.mockReset();
    document.documentElement.classList.remove("dark");
  });

  it("opens the training app with embed and trainer flags after SSO", async () => {
    issue.mockResolvedValue({ token: "trainer-token" });
    render(<ProfessionalTrainingEmbed />);
    const frame = await screen.findByTitle("Montagem de treinos");
    expect(frame).toHaveAttribute("src", expect.stringContaining("http://training.test/?"));
    expect(frame.getAttribute("src")).toContain("embed=1");
    expect(frame.getAttribute("src")).toContain("trainer=1");
    expect(frame.getAttribute("src")).toContain("theme=light");
    expect(frame.getAttribute("src")).toContain("#sso=trainer-token");
  });

  it("shows a retry state when the trainer token is unavailable", async () => {
    issue.mockResolvedValue({ token: null });
    render(<ProfessionalTrainingEmbed />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeInTheDocument());
    expect(screen.queryByTitle("Montagem de treinos")).not.toBeInTheDocument();
  });
});
