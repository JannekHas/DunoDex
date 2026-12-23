/** Spielregeln aus dem Konzept. Server und App benutzen genau diese Datei. */
export const RARITIES = ["gewoehnlich", "ungewoehnlich", "selten", "episch", "legendaer"] as const;
export type Rarity = (typeof RARITIES)[number];

export const PACKS_PER_DAY = 2;
export const DAY_START_HOUR = 2;
export const LATE_LIMIT_MS = 48 * 60 * 60 * 1000;
export const CAFFEINE_HINT_MG = 400;
/** So viele Lieblingskarten passen in die Vitrine. */
export const SHOWCASE_SIZE = 3;
export const FUSE_COUNT = 5;
export const PITY_AFTER = 5;

/** Chancen in Promille, Reihenfolge wie RARITIES. */
export const CHANCES = [600, 250, 100, 40, 10] as const;
export const PITY_CHANCES = [0, 625, 250, 100, 25] as const;

/** roll ist eine Zufallszahl von 0 bis 999. */
export function pickRarity(commonsInRow: number, roll: number): Rarity {
  const chances = commonsInRow >= PITY_AFTER ? PITY_CHANCES : CHANCES;
  let limit = 0;
  for (const [index, chance] of chances.entries()) {
    limit += chance;
    if (roll < limit) return RARITIES[index]!;
  }
  throw new RangeError(`Ungültiger Wurf: ${roll}`);
}

export function nextCommonsInRow(commonsInRow: number, drawn: Rarity): number {
  return drawn === "gewoehnlich" ? commonsInRow + 1 : 0;
}

/** Nächste Rarität beim Verschmelzen. Legendär gibt es nur durch Ziehen. */
export function fuseResult(rarity: Rarity): Rarity | null {
  const next = RARITIES[RARITIES.indexOf(rarity) + 1];
  return next && next !== "legendaer" ? next : null;
}

const berlin = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Spieltag als "2026-12-22". Er wechselt um 2:00 Uhr deutscher Zeit. */
export function dayKey(time: number): string {
  const parts = Object.fromEntries(berlin.formatToParts(time).map((p) => [p.type, p.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return Number(parts.hour) < DAY_START_HOUR ? addDays(date, -1) : date;
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const caffeineFor = (mg100: number, ml: number): number => Math.round((mg100 * ml) / 100);
