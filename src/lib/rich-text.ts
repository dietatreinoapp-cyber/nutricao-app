// Formatação leve (+ __sublinhado__) (browser-safe) das orientações da dieta: **negrito**, "- " marcador, "1. " numerada, "[ ] "/"[x] " checklist.
export type RichBlock =
  | { type: "p"; text: string }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "check"; items: { done: boolean; text: string }[] };

export function parseRich(src: string): RichBlock[] {
  const out: RichBlock[] = [];
  for (const raw of src.split("\n")) {
    const line = raw.trimEnd();
    const last = out[out.length - 1];
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^\s*\[( |x|X)\]\s+(.*)$/))) {
      const it = { done: m[1] !== " ", text: m[2] ?? "" };
      if (last?.type === "check") last.items.push(it); else out.push({ type: "check", items: [it] });
    } else if ((m = line.match(/^\s*[-•*]\s+(.*)$/))) {
      if (last?.type === "ul") last.items.push(m[1] ?? ""); else out.push({ type: "ul", items: [m[1] ?? ""] });
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      if (last?.type === "ol") last.items.push(m[1] ?? ""); else out.push({ type: "ol", items: [m[1] ?? ""] });
    } else if (line.trim()) {
      out.push({ type: "p", text: line });
    }
  }
  return out;
}

/** Divide o texto em trechos normais e em negrito. */
export function splitBold(text: string): { bold: boolean; text: string }[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((t) =>
    t.startsWith("**") && t.endsWith("**") && t.length > 4 ? { bold: true, text: t.slice(2, -2) } : { bold: false, text: t });
}

/** Divide o texto em trechos com **negrito** e/ou __sublinhado__. */
export function splitMarks(text: string): { bold: boolean; underline: boolean; text: string }[] {
  const out: { bold: boolean; underline: boolean; text: string }[] = [];
  for (const t of text.split(/(\*\*[^*]+\*\*|__[^_]+__)/g).filter(Boolean)) {
    if (t.length > 4 && t.startsWith("**") && t.endsWith("**")) out.push({ bold: true, underline: false, text: t.slice(2, -2) });
    else if (t.length > 4 && t.startsWith("__") && t.endsWith("__")) out.push({ bold: false, underline: true, text: t.slice(2, -2) });
    else out.push({ bold: false, underline: false, text: t });
  }
  return out;
}

/** Envolve a seleção [s,e) com o marcador; retorna novo texto e nova seleção. */
export function wrapSelection(value: string, s: number, e: number, mark: "**" | "__") {
  const sel = value.slice(s, e) || "texto";
  return { text: value.slice(0, s) + mark + sel + mark + value.slice(e), start: s + mark.length, end: s + mark.length + sel.length };
}

export function plainRichText(text: string): string {
  return splitMarks(text)
    .map((part) => part.text)
    .join("");
}

/** Each list line or paragraph becomes one bullet item (markup stripped). */
export function richTextGuidelineItems(src: string): string[] {
  const items: string[] = [];
  for (const block of parseRich(src)) {
    if (block.type === "ul" || block.type === "ol") {
      for (const line of block.items) {
        const plain = plainRichText(line).trim();
        if (plain) items.push(plain);
      }
    } else if (block.type === "check") {
      for (const line of block.items) {
        const plain = plainRichText(line.text).trim();
        if (plain) items.push(plain);
      }
    } else if (block.type === "p") {
      const plain = plainRichText(block.text).trim();
      if (plain) items.push(plain);
    }
  }
  return items;
}

export function dietGuidelineItemsFromFields(
  diet: Record<string, string | null | undefined> | null | undefined,
  fieldKeys: readonly string[],
): string[] {
  if (!diet) return [];
  const out: string[] = [];
  for (const key of fieldKeys) {
    const raw = diet[key];
    if (!raw?.trim()) continue;
    out.push(...richTextGuidelineItems(raw));
  }
  return out;
}
