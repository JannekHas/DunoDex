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
