function bumpViewportMeta(doc: Document) {
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return;
  const original = meta.content;
  const base = original.replace(/,?\s*maximum-scale=\d+(\.\d+)?/gi, "");
  meta.content = `${base}, maximum-scale=1`;
  window.setTimeout(() => {
    meta.content = original;
  }, 300);
}

/** Restaura o zoom do Diário após o teclado iOS em inputs do iframe de treino. */
export function resetIosInputZoom() {
  if (typeof window === "undefined") return;
  bumpViewportMeta(document);
  const { scrollX, scrollY } = window;
  window.scrollTo(scrollX, Math.max(0, scrollY - 1));
  window.scrollTo(scrollX, scrollY);
}