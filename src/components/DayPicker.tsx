import { WEEKDAYS } from "@/lib/nutrition";

export function DayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {WEEKDAYS.map((d) => {
        const on = value.includes(d.value);
        return (
          <button key={d.value} type="button" aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== d.value) : [...value, d.value])}
            className={`rounded-full border px-3 py-1 text-sm ${on ? "bg-primary text-primary-foreground" : "bg-card"}`}>{d.short}</button>
        );
      })}
    </div>
  );
}
