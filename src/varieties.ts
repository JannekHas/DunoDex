import { RARITIES, type Rarity, caffeineFor } from "../shared/rules";
import type { Card, Owned, ScanInput, State, Variety } from "../shared/types";

export interface AlbumEntry {
  variety: Variety;
  cards: number;
  rarities: Rarity[];
}

/** Fasst die eigenen Karten so zusammen, wie der Server es für das Album eines Freundes tut. */
export function ownedOf({ discovered, cards }: Pick<State, "discovered" | "cards">): Owned[] {
  return Object.entries(discovered).flatMap(([varietyId, rarities]) =>
    rarities.map((rarity): Owned => {
      const same = cards.filter((card) => card.varietyId === varietyId && card.rarity === rarity);
      const numbers = same.flatMap((card) => (card.number === null ? [] : [card.number]));
      return { varietyId, rarity, count: same.length, best: numbers.length ? Math.min(...numbers) : null };
    }),
  );
}

/**
 * Sorten im Album: alle aktuellen, alte erst ab dem Fund.
 * Vorn stehen die mit den meisten Karten, noch nicht entdeckte zuletzt.
 */
export function albumEntries(varieties: Variety[], owned: Owned[]): AlbumEntry[] {
  return varieties
    .map((variety) => {
      const own = owned.filter((item) => item.varietyId === variety.id);
      return { variety, cards: own.reduce((sum, item) => sum + item.count, 0), rarities: own.map((item) => item.rarity) };
    })
    .filter(({ variety, rarities }) => !variety.old || rarities.length)
    .sort((a, b) => b.cards - a.cards || b.rarities.length - a.rarities.length);
}

/** Teilt die Sorten zweier Alben auf. "missing" fehlt mir, "mine" habe nur ich. */
export function compareAlbums(own: AlbumEntry[], other: AlbumEntry[]): Record<"missing" | "both" | "mine", AlbumEntry[]> {
  const found = (entries: AlbumEntry[]) => entries.filter((entry) => entry.rarities.length > 0);
  const has = (entries: AlbumEntry[], id: string) => entries.some((entry) => entry.variety.id === id);
  const [mine, theirs] = [found(own), found(other)];
  return {
    missing: theirs.filter((entry) => !has(mine, entry.variety.id)),
    both: theirs.filter((entry) => has(mine, entry.variety.id)),
    mine: mine.filter((entry) => !has(theirs, entry.variety.id)),
  };
}

/** Rangliste nach entdeckten Sorten. Bei Gleichstand teilt man sich den Platz. */
export function ranking<T extends { name: string; varieties: number }>(people: T[]): (T & { rank: number })[] {
  return [...people]
    .sort((a, b) => b.varieties - a.varieties || a.name.localeCompare(b.name, "de"))
    .map((person) => ({ ...person, rank: 1 + people.filter((other) => other.varieties > person.varieties).length }));
}

export type AlbumFilter = "all" | "found" | "missing" | "nearly";
const FILTERS: Record<AlbumFilter, (found: number) => boolean> = {
  all: () => true,
  found: (n) => n > 0,
  missing: (n) => n === 0,
  nearly: (n) => n === RARITIES.length - 1,
};
/** Jedes getippte Wort muss im Namen vorkommen, die Reihenfolge ist egal. */
export function searchAlbum(entries: AlbumEntry[], text: string, filter: AlbumFilter): AlbumEntry[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(({ variety, rarities }) => {
    const name = variety.name.toLowerCase();
    return FILTERS[filter](rarities.length) && words.every((word) => name.includes(word));
  });
}

export type CardOrder = "rarest" | "newest" | "number" | "name";
export interface CardChoice {
  order: CardOrder;
  rarity: Rarity | "";
  photo: "" | "with" | "without";
  firstOwner: boolean;
}
/** Filtert und sortiert Karten. Alle Filter gelten zusammen. Bei Gleichstand steht die seltenere vorn. */
export function arrangeCards(cards: Card[], choice: CardChoice, photos: Set<string>, nameOf: (card: Card) => string): Card[] {
  const rarest = (a: Card, b: Card) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity);
  // Verschmolzene Karten haben keine Nummer und kommen zuletzt.
  const number = (card: Card) => card.number ?? Number.MAX_SAFE_INTEGER;
  const orders: Record<CardOrder, (a: Card, b: Card) => number> = {
    rarest,
    newest: (a, b) => b.date - a.date,
    number: (a, b) => number(a) - number(b),
    name: (a, b) => nameOf(a).localeCompare(nameOf(b), "de"),
  };
  return cards
    .filter(
      (card) =>
        (!choice.rarity || card.rarity === choice.rarity) &&
        (!choice.firstOwner || card.number === 1) &&
        (!choice.photo || photos.has(card.id) === (choice.photo === "with")),
    )
    .sort((a, b) => orders[choice.order](a, b) || rarest(a, b) || number(a) - number(b));
}

export function findBarcode(varieties: Variety[], code: string) {
  for (const variety of varieties) {
    const match = variety.barcodes.find((barcode) => barcode.code === code);
    if (match) return { variety, ml: match.ml };
  }
  return null;
}

export function estimateMg(varieties: Variety[], input: ScanInput): number {
  const variety = varieties.find((v) => v.id === input.varietyId);
  return variety ? caffeineFor(variety.mg100, input.ml) : 0;
}
