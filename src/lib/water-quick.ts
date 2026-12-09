import { useEffect, useState } from "react";

const KEY = "ccg-water-quick-ml";
const EVT = "ccg-water-quick-change";
export const WATER_QUICK_EDIT_EVT = "ccg-water-quick-edit-request";

export function requestWaterQuickEdit() {
  window.dispatchEvent(new Event(WATER_QUICK_EDIT_EVT));
}
export const DEFAULT_WATER_QUICK_ML = 500;

/** Parses a user-typed quick-add amount; accepts 50–5000 ml. */
export function parseWaterQuick(raw: string): number | null {
  const n = Math.round(Number(raw.replace(",", ".")));
  return Number.isFinite(n) && n >= 50 && n <= 5000 ? n : null;
}

export function useWaterQuickMl(): [number, (ml: number) => void] {
  const [ml, setMl] = useState(DEFAULT_WATER_QUICK_ML);
  useEffect(() => {
    const read = () => setMl(parseWaterQuick(localStorage.getItem(KEY) ?? "") ?? DEFAULT_WATER_QUICK_ML);
    read();
    window.addEventListener(EVT, read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener(EVT, read); window.removeEventListener("storage", read); };
  }, []);
  const save = (v: number) => { localStorage.setItem(KEY, String(v)); window.dispatchEvent(new Event(EVT)); };
  return [ml, save];
}
