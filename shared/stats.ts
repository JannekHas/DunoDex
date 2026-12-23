import { addDays } from "./rules.ts";
import type { Entry } from "./types.ts";

export type Period = "tag" | "woche" | "monat" | "jahr";

export function periodStart(period: Period, today: string): string {
  if (period === "tag") return today;
  if (period === "monat") return `${today.slice(0, 7)}-01`;
  if (period === "jahr") return `${today.slice(0, 4)}-01-01`;
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Montag = 0
  return addDays(today, -weekday);
}

export interface Bar {
  label: string;
  mg: number;
  now: boolean;
}

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

/** Balken fürs Diagramm: Woche und Monat pro Tag, das Jahr pro Monat. Ein einzelner Tag hat keins. */
export function caffeineBars(entries: Entry[], period: Period, today: string): Bar[] {
  if (period === "tag") return [];
  const start = periodStart(period, today);
  const length = period === "jahr" ? 7 : 10; // so viele Zeichen vom Datum bilden einen Balken
  const sums = new Map<string, number>();
  for (const { drunk, day, mg } of entries) {
    if (drunk) sums.set(day.slice(0, length), (sums.get(day.slice(0, length)) ?? 0) + mg);
  }
  const bar = (key: string, label: string): Bar => ({ label, mg: sums.get(key) ?? 0, now: today.startsWith(key) });
  if (period === "woche") return WEEKDAYS.map((label, i) => bar(addDays(start, i), label));
  if (period === "jahr") return MONTHS.map((label, i) => bar(`${start.slice(0, 5)}${String(i + 1).padStart(2, "0")}`, label));
  const bars: Bar[] = [];
  for (let day = start; day.slice(0, 7) === start.slice(0, 7); day = addDays(day, 1)) bars.push(bar(day, String(bars.length + 1)));
  return bars;
}

/** "Nicht getrunken" zählt nicht mit. Der Durchschnitt beginnt frühestens beim ersten Eintrag. */
export function summarize(entries: Entry[], period: Period, today: string) {
  const drunk = entries.filter((entry) => entry.drunk);
  const first = drunk.reduce((min, entry) => (entry.day < min ? entry.day : min), today);
  const start = periodStart(period, today);
  const inPeriod = drunk.filter((entry) => entry.day >= start && entry.day <= today);
  const mg = inPeriod.reduce((sum, entry) => sum + entry.mg, 0);
  const from = first > start ? first : start;
  const days = Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000) + 1;

  const counts = new Map<string, number>();
  for (const entry of inPeriod) {
    const key = entry.varietyId ?? entry.customName ?? "";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const favorite = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { cans: inPeriod.length, mg, mgPerDay: Math.round(mg / days), favorite };
}
