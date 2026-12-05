import * as React from "react";
import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Parses "YYYY-MM-DD" as a local date (no timezone shift). */
export function parseDayISO(v?: string | null): Date | undefined {
  if (!v) return undefined;
  const [y, m, d] = v.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Formats a local date as "YYYY-MM-DD". */
export function toDayISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const NAV_START = new Date(new Date().getFullYear() - 10, 0, 1);
const NAV_END = new Date(new Date().getFullYear() + 10, 11, 1);

type Props = {
  id: string;
  label: string;
  /** Stored value in YYYY-MM-DD. */
  value?: string | null;
  onChange: (value: string) => void;
  /** Earliest selectable day (inclusive). */
  minDate?: string | null;
  /** Latest selectable day (inclusive). */
  maxDate?: string | null;
  placeholder?: string;
  disabled?: boolean;
};

/** Date input that opens a floating calendar instead of the browser's native picker. */
export function DatePickerField({ id, label, value, onChange, minDate, maxDate, placeholder = "Selecionar data", disabled }: Props) {
  const [open, setOpen] = React.useState(false);
  const selected = parseDayISO(value);
  const min = parseDayISO(minDate);
  const max = parseDayISO(maxDate);

  const matchers: Array<{ before: Date } | { after: Date }> = [];
  if (min) matchers.push({ before: min });
  if (max) matchers.push({ after: max });

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn("w-full justify-start text-left font-normal", !selected && "text-muted-foreground")}
          >
            <CalendarIcon />
            <span className="truncate">{selected ? format(selected, "dd/MM/yyyy") : placeholder}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected ?? min ?? max ?? new Date()}
            {...(matchers.length ? { disabled: matchers } : {})}
            startMonth={NAV_START}
            endMonth={NAV_END}
            captionLayout="dropdown"
            onSelect={(day) => {
              if (!day) return;
              onChange(toDayISO(day));
              setOpen(false);
            }}
            initialFocus
            className={cn("p-3 pointer-events-auto")}
          />
          <div className="flex items-center justify-between border-t px-2 py-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Limpar
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Fechar
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
