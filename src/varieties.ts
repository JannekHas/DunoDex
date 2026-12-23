import { caffeineFor } from "../shared/rules";
import type { ScanInput, State, Variety } from "../shared/types";

/** Sorten im Album: alle aktuellen, alte erst ab dem eigenen Fund. */
export const albumVarieties = ({ varieties, discovered }: Pick<State, "varieties" | "discovered">): Variety[] =>
  varieties.filter((variety) => !variety.old || discovered[variety.id]?.length);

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
