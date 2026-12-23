import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { caffeineFor } from "../shared/rules";
import type { Variety } from "../shared/types";
import { albumVarieties } from "../src/varieties";

const list = JSON.parse(readFileSync("server/sorten.json", "utf8")) as Variety[];
const codes = list.flatMap((variety) => variety.barcodes.map((barcode) => barcode.code));

test("jede Sorte ist vollständig und kommt nur einmal vor", () => {
  expect(new Set(list.map((v) => v.id)).size).toBe(list.length);
  expect(new Set(list.map((v) => v.name)).size).toBe(list.length);
  for (const variety of list) {
    expect(variety.color, variety.id).toMatch(/^#[0-9a-f]{6}$/);
    expect(variety.mg100, variety.id).toBeGreaterThanOrEqual(28);
    expect(variety.mg100, variety.id).toBeLessThanOrEqual(60);
  }
});

test("kein Barcode gehört zu zwei Sorten", () => {
  expect(codes.filter((code, i) => codes.indexOf(code) !== i)).toEqual([]);
});

test("alle Barcodes haben 13 Stellen und eine richtige Prüfziffer", () => {
  for (const code of codes) {
    expect(code).toMatch(/^\d{13}$/);
    const sum = [...code].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
    expect(sum % 10, code).toBe(0);
  }
});

test("alte Sorten erscheinen im Album erst nach dem eigenen Fund", () => {
  const ids = (discovered: Parameters<typeof albumVarieties>[0]["discovered"]) =>
    albumVarieties({ varieties: list, discovered }).map((v) => v.id);
  expect(ids({})).toHaveLength(32);
  expect(ids({})).not.toContain("ripper");
  expect(ids({ ripper: ["selten"] })).toHaveLength(33);
  expect(ids({ ripper: ["selten"] })).toContain("ripper");
});

test("Koffein laut Hersteller je 500-ml-Dose", () => {
  const mg = (id: string, ml = 500) => caffeineFor(list.find((v) => v.id === id)!.mg100, ml);
  expect(mg("original")).toBe(160);
  expect(mg("ultra-white")).toBe(150);
  expect(mg("ultra-fantasy-ruby")).toBe(160);
  expect(mg("espresso-milk", 250)).toBe(150);
});
