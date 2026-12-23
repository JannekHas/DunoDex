import { type Rarity, caffeineFor } from "../shared/rules";
import type { ScanInput, State, Variety } from "../shared/types";

export interface AlbumEntry {
  variety: Variety;
  cards: number;
  rarities: Rarity[];
}

/**
 * Sorten im Album: alle aktuellen, alte erst ab dem eigenen Fund.
 * Vorn stehen die mit den meisten Karten, noch nicht entdeckte zuletzt.
 */
export function albumEntries({ varieties, discovered, cards }: Pick<State, "varieties" | "discovered" | "cards">): AlbumEntry[] {
  const counts = new Map<string, number>();
  for (const card of cards) counts.set(card.varietyId, (counts.get(card.varietyId) ?? 0) + 1);
  return varieties
    .map((variety) => ({ variety, cards: counts.get(variety.id) ?? 0, rarities: discovered[variety.id] ?? [] }))
    .filter(({ variety, rarities }) => !variety.old || rarities.length)
    .sort((a, b) => b.cards - a.cards || b.rarities.length - a.rarities.length);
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
