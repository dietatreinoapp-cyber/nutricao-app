import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DatePickerField, parseDayISO, toDayISO } from "@/components/DatePickerField";

describe("DatePickerField", () => {
  it("shows the stored plan date as dd/MM/yyyy", () => {
    render(<DatePickerField id="ini" label="Início" value="2026-10-16" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /Início/ })).toHaveTextContent("16/10/2026");
  });

  it("opens a floating calendar and returns the picked day as YYYY-MM-DD", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <DatePickerField id="ini" label="Início" value="2026-10-16" onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Início/ }));
    const cell = await waitFor(() => {
      const found = container.ownerDocument.querySelector('[data-day="2026-10-28"] button');
      expect(found).toBeTruthy();
      return found as HTMLElement;
    });
    fireEvent.click(cell);
    expect(onChange).toHaveBeenCalledWith("2026-10-28");
  });

  it("keeps days before the plan start date unselectable", async () => {
    const { container } = render(
      <DatePickerField id="fim" label="Fim" value="2026-10-16" minDate="2026-10-16" onChange={() => {}} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Fim/ }));
    await waitFor(() => {
      const day = container.ownerDocument.querySelector('[data-day="2026-10-05"] button') as HTMLButtonElement | null;
      expect(day?.disabled).toBe(true);
    });
  });

  it("round-trips local dates without a timezone shift", () => {
    expect(toDayISO(parseDayISO("2026-10-16")!)).toBe("2026-10-16");
    expect(parseDayISO("2026-10-16")!.getMonth()).toBe(9);
    expect(parseDayISO(null)).toBeUndefined();
    expect(toDayISO(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});
