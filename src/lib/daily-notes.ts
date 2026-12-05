/** Regras das “Notas do dia”: limite diário e janela de edição/exclusão. */
export const DAILY_NOTES_LIMIT = 10;
export const DAILY_NOTE_MAX_CHARS = 2000;
export const NOTE_EDIT_WINDOW_MS = 48 * 60 * 60 * 1000;

export function canAddDailyNote(countToday: number) {
  return countToday < DAILY_NOTES_LIMIT;
}

export function canEditDailyNote(createdAt: string, now: number = Date.now()) {
  return now - new Date(createdAt).getTime() <= NOTE_EDIT_WINDOW_MS;
}
