/** Browser-safe rules for the professional notification center. */
export type ProNotice = { id: string; kind: string; title: string; message: string; read_at: string | null; created_at: string; patient_id?: string | null };

/** Same event (kind + patient + message, same day) counts once; keeps the newest, unread wins. */
export function dedupeNotices(list: ProNotice[]): ProNotice[] {
  const seen = new Map<string, ProNotice>();
  const sorted = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const n of sorted) {
    const key = `${n.kind}|${n.patient_id ?? ""}|${n.message}|${n.created_at.slice(0, 10)}`;
    const prev = seen.get(key);
    if (!prev) seen.set(key, n);
    else if (prev.read_at && !n.read_at) seen.set(key, { ...n, created_at: prev.created_at });
  }
  return [...seen.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Ids that share an event with the given notice, so marking one as read marks every duplicate. */
export function duplicateIds(list: ProNotice[], n: ProNotice): string[] {
  const key = (x: ProNotice) => `${x.kind}|${x.patient_id ?? ""}|${x.message}|${x.created_at.slice(0, 10)}`;
  return list.filter((x) => key(x) === key(n)).map((x) => x.id);
}

/** Active = unread; history = read and not cleared (read after the clear cutoff). */
export function splitNotices(list: ProNotice[], clearedBefore: string | null) {
  const d = dedupeNotices(list);
  return {
    active: d.filter((n) => !n.read_at),
    history: d.filter((n) => n.read_at && (!clearedBefore || n.read_at > clearedBefore)),
  };
}
