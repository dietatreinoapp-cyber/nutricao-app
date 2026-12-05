import { useRef } from "react";
import { Bold, List, ListOrdered, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { parseRich, splitMarks } from "@/lib/rich-text";

export function Inline({ text }: { text: string }) {
  return <>{splitMarks(text).map((s, i) => s.bold ? <strong key={i}>{s.text}</strong> : s.underline ? <u key={i}>{s.text}</u> : <span key={i}>{s.text}</span>)}</>;
}

export function RichTextView({ value }: { value: string }) {
  return (
    <div className="space-y-1.5 text-sm">
      {parseRich(value).map((b, i) => {
        if (b.type === "p") return <p key={i}><Inline text={b.text} /></p>;
        if (b.type === "ul") return <ul key={i} className="list-disc space-y-0.5 pl-5">{b.items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</ul>;
        if (b.type === "ol") return <ol key={i} className="list-decimal space-y-0.5 pl-5">{b.items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</ol>;
        if (b.type !== "check") return null;
        return (
          <ul key={i} className="space-y-0.5">
            {b.items.map((t, j) => (
              <li key={j} className="flex items-start gap-2">
                <span aria-hidden className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${t.done ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground"}`}>{t.done ? "✓" : ""}</span>
                <span><Inline text={t.text} /></span>
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}

export function RichTextEditor({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  function bold() {
    const el = ref.current; if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const sel = value.slice(s, e) || "texto";
    onChange(value.slice(0, s) + `**${sel}**` + value.slice(e));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + 2, s + 2 + sel.length); });
  }
  function prefix(kind: "ul" | "ol" | "check") {
    const el = ref.current; if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const start = value.lastIndexOf("\n", s - 1) + 1;
    const lines = value.slice(start, e).split("\n");
    const out = lines.map((l, i) => (kind === "ul" ? "- " : kind === "ol" ? `${i + 1}. ` : "[ ] ") + l.replace(/^(\s*([-•*]|\d+[.)]|\[( |x|X)\])\s+)/, ""));
    onChange(value.slice(0, start) + out.join("\n") + value.slice(e));
    requestAnimationFrame(() => el.focus());
  }
  const tools = [
    { icon: Bold, label: "Negrito", run: bold },
    { icon: List, label: "Marcadores", run: () => prefix("ul") },
    { icon: ListOrdered, label: "Lista numerada", run: () => prefix("ol") },
    { icon: ListChecks, label: "Checklist", run: () => prefix("check") },
  ];
  return (
    <div className="rounded-md border">
      <div className="flex gap-1 border-b bg-muted/40 p-1">
        {tools.map((t) => (
          <Button key={t.label} type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={t.run} aria-label={t.label} title={t.label}><t.icon className="h-4 w-4" /></Button>
        ))}
      </div>
      <Textarea ref={ref} id={id} rows={3} className="rounded-none border-0 focus-visible:ring-0" value={value} onChange={(e) => onChange(e.target.value)} />
      {value.trim() && (
        <div className="border-t bg-muted/20 p-2">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Como o paciente verá</p>
          <RichTextView value={value} />
        </div>
      )}
    </div>
  );
}
