import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TrainingSheetEmbed } from "./TrainingSheetEmbed";
import { DiaryCarousel } from "./DiaryCarousel";
import { useState } from "react";

const mocks = vi.hoisted(() => ({ issue: vi.fn(), error: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => mocks.issue }));
vi.mock("@/lib/training-sso.functions", () => ({ createTrainingLoginToken: vi.fn() }));
vi.mock("@/lib/partner-apps", () => ({
  TRAINING_DIARY_URL: "http://training.test",
  resolveNutritionAppOrigin: () => "http://nutrition.test",
}));
vi.mock("sonner", () => ({ toast: { error: mocks.error } }));
afterEach(() => { cleanup(); document.documentElement.classList.remove("dark"); vi.restoreAllMocks(); mocks.issue.mockReset(); mocks.error.mockReset(); });

async function open() {
  mocks.issue.mockResolvedValueOnce({ token: "first-token" });
  render(<TrainingSheetEmbed />);
  fireEvent.click(screen.getByRole("button", { name: "Abrir minha ficha de treino" }));
  await screen.findByRole("dialog");
}

function suspendAndReturn() {
  let visibility: DocumentVisibilityState = "hidden";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  fireEvent(document, new Event("visibilitychange"));
  visibility = "visible";
  fireEvent(document, new Event("visibilitychange"));
  fireEvent(window, new Event("focus"));
}

describe("training sheet reconnect", () => {
  it("warns when the diary is recording outside today", async () => {
    mocks.issue.mockResolvedValueOnce({ token: "dated-token" });
    render(<TrainingSheetEmbed selectedDate="2000-01-01" />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Abrir minha ficha de treino" }));
    await screen.findByRole("dialog");
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(new URL(screen.getByTitle("Ficha de treino").getAttribute("src") ?? "").searchParams.get("date")).toBe("2000-01-01");
  });
  it("opens directly from the Treinos shortcut and reopens after returning", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    function Diary() {
      const [request, setRequest] = useState(0);
      return <DiaryCarousel onTabClick={key => { if (key === "treino") setRequest(value => value + 1); }} slides={[
        { key: "agua", icon: "", label: "Água", content: <div /> },
        { key: "treino", icon: "", label: "Treinos", content: <TrainingSheetEmbed openRequest={request} /> },
      ]} />;
    }
    mocks.issue.mockResolvedValue({ token: "shortcut-token" });
    render(<Diary />);
    expect(mocks.issue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ir para Treinos" }));
    expect(mocks.issue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "Treinos" }));
    await screen.findByRole("dialog");
    expect(mocks.issue).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Treinos" }));
    await screen.findByRole("dialog");
    expect(mocks.issue).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });
  it("does not open the sheet when swiping to Treinos", () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const change = vi.fn();
    const shortcut = vi.fn();
    const { container } = render(<DiaryCarousel onChange={change} onTabClick={shortcut} slides={[
      { key: "agua", icon: "", label: "Água", content: <div /> },
      { key: "treino", icon: "", label: "Treinos", content: <TrainingSheetEmbed /> },
    ]} />);
    const panel = container.querySelector(".overflow-hidden");
    if (!panel) throw new Error("Missing carousel panel");
    fireEvent.touchStart(panel, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchMove(panel, { touches: [{ clientX: 20, clientY: 100 }] });
    fireEvent.touchEnd(panel);
    expect(change).toHaveBeenCalledWith("treino");
    expect(shortcut).not.toHaveBeenCalled();
    expect(mocks.issue).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it.each(["light", "dark"])("passes the active %s theme when opening the sheet", async theme => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    await open();
    const url = new URL(screen.getByTitle("Ficha de treino").getAttribute("src") ?? "");
    expect(url.searchParams.get("theme")).toBe(theme);
    expect(url.searchParams.get("embed")).toBe("1");
    expect(url.hash).toBe("#sso=first-token");
  });
  it("uses the current theme when reconnecting after suspension", async () => {
    await open();
    document.documentElement.classList.add("dark");
    mocks.issue.mockResolvedValueOnce({ token: "new-token" });
    suspendAndReturn();
    await waitFor(() => {
      const url = new URL(screen.getByTitle("Ficha de treino").getAttribute("src") ?? "");
      expect(url.hash).toBe("#sso=new-token");
      expect(url.searchParams.get("theme")).toBe("dark");
    });
  });
  it("replaces the consumed login token once on resume", async () => {
    await open();
    mocks.issue.mockResolvedValueOnce({ token: "new-token" });
    suspendAndReturn();
    await waitFor(() => expect(screen.getByTitle("Ficha de treino").getAttribute("src")).toContain("#sso=new-token"));
    expect(mocks.issue).toHaveBeenCalledTimes(2);
  });
  it("does not reopen a closed sheet when reconnection finishes late", async () => {
    await open();
    let resolve: ((value: { token: string }) => void) | undefined;
    const pending = new Promise<{ token: string }>(done => { resolve = done; });
    mocks.issue.mockReturnValueOnce(pending);
    suspendAndReturn();
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    await act(async () => { resolve?.({ token: "late-token" }); await pending; });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).not.toBe("hidden");
  });
  it("keeps the sheet on network failure and allows a fresh retry", async () => {
    await open();
    mocks.issue.mockRejectedValueOnce(new Error("Offline"));
    suspendAndReturn();
    const retry = await screen.findByRole("button", { name: "Reconectar" });
    expect(screen.getByTitle("Ficha de treino").getAttribute("src")).toContain("first-token");
    mocks.issue.mockResolvedValueOnce({ token: "retry-token" });
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByTitle("Ficha de treino").getAttribute("src")).toContain("retry-token"));
  });
});