export type PatientNotice = {
  id: string; kind: string; title: string; message: string;
  available_at: string; read_at: string | null; resolved_at: string | null;
  week_date: string | null; diet_id: string | null;
};

export function openNotices(notices: PatientNotice[], now = Date.now()) {
  return notices.filter((n) => !n.resolved_at && Date.parse(n.available_at) <= now);
}

export function hasUnreadNotices(notices: PatientNotice[], now = Date.now()) {
  return openNotices(notices, now).some((n) => !n.read_at);
}

/** Notices the patient already opened and can remove from the inbox. */
export function readNoticesToClear(notices: PatientNotice[], now = Date.now()) {
  return openNotices(notices, now).filter((n) => !!n.read_at);
}

export const checkinSnoozeKey = (patientId: string, week: string) => `ccg-checkin-snooze:${patientId}:${week}`;