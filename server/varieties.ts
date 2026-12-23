import { readFileSync, statSync } from "node:fs";
import type { Variety } from "../shared/types.ts";

/** Liest die Sortenliste neu ein, sobald sich die Datei ändert. Kein Neustart, kein App-Update. */
export function varietyList(file: string): () => Variety[] {
  let loadedAt = 0;
  let list: Variety[] = [];
  return () => {
    const changedAt = statSync(file).mtimeMs;
    if (changedAt !== loadedAt) {
      try {
        list = JSON.parse(readFileSync(file, "utf8")) as Variety[];
      } catch (error) {
        if (!list.length) throw error;
        console.error("Sortenliste ist fehlerhaft, die alte gilt weiter:", error);
      }
      loadedAt = changedAt;
    }
    return list;
  };
}
