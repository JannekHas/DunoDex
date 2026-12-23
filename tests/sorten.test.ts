import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { caffeineFor } from "../shared/rules";
import type { Card, Variety } from "../shared/types";
import { CAN_DESIGNS, MOTIFS, canSvg } from "../src/cans";
import { albumEntries, arrangeCards, compareAlbums, ownedOf, ranking, searchAlbum } from "../src/varieties";

type Discovered = Parameters<typeof ownedOf>[0]["discovered"];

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
  const ids = (discovered: Discovered) =>
    albumEntries(list, ownedOf({ discovered, cards: [] })).map((entry) => entry.variety.id);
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

test("im Album stehen die Sorten mit den meisten Karten vorn", () => {
  const cards = ["original", "original", "ultra-white", "ultra-white", "ultra-white", "assault"].map((varietyId) => ({ varietyId, rarity: "gewoehnlich", number: 1 }) as Card);
  const discovered = {
    original: ["gewoehnlich"], "ultra-white": ["gewoehnlich"], assault: ["gewoehnlich"],
    monarch: ["selten"], // entdeckt, aber alle Karten verschmolzen
  } as Discovered;
  const entries = albumEntries(list, ownedOf({ discovered, cards }));
  expect(entries.slice(0, 5).map((entry) => [entry.variety.id, entry.cards])).toEqual([
    ["ultra-white", 3], ["original", 2], ["assault", 1], ["monarch", 0], ["zero-sugar", 0],
  ]);
});

test("Album durchsuchen und filtern", () => {
  const discovered = { original: ["gewoehnlich"], "ultra-white": ["gewoehnlich", "ungewoehnlich", "selten", "episch"] } as Discovered;
  const entries = albumEntries(list, ownedOf({ discovered, cards: [] }));
  const names = (...args: [string, Parameters<typeof searchAlbum>[2]]) => searchAlbum(entries, ...args).map((e) => e.variety.id);
  expect(names("", "all")).toHaveLength(entries.length);
  expect(names(" WHITE ultra ", "all")).toEqual(["ultra-white"]);
  expect(names("", "found").sort()).toEqual(["original", "ultra-white"]);
  expect(names("", "missing")).toHaveLength(entries.length - 2);
  expect(names("", "nearly")).toEqual(["ultra-white"]);
  expect(names("ultra", "missing")).not.toContain("ultra-white");
  expect(names("gibtsnicht", "all")).toEqual([]);
});

test("Album-Vergleich", () => {
  const album = (...ids: string[]) =>
    albumEntries(list, ownedOf({ discovered: Object.fromEntries(ids.map((id) => [id, ["gewoehnlich"]])) as Discovered, cards: [] }));
  const parts = compareAlbums(album("original", "monarch"), album("original", "assault", "ripper"));
  const ids = (key: keyof typeof parts) => parts[key].map((entry) => entry.variety.id).sort();
  expect([ids("missing"), ids("both"), ids("mine")]).toEqual([["assault", "ripper"], ["original"], ["monarch"]]);
});

test("Rangliste mit geteilten Plätzen", () => {
  const people = [["Ben", 2], ["Anna", 5], ["Cleo", 2], ["Dora", 0]].map(([name, varieties]) => ({ name: name as string, varieties: varieties as number }));
  expect(ranking(people).map((p) => [p.rank, p.name])).toEqual([[1, "Anna"], [2, "Ben"], [2, "Cleo"], [4, "Dora"]]);
});

test("Karten filtern und sortieren", () => {
  const card = (id: string, varietyId: string, rarity: Card["rarity"], number: number | null, date: number): Card => ({ id, varietyId, rarity, number, date });
  const cards = [
    card("a", "original", "gewoehnlich", 1, 1),
    card("b", "monarch", "selten", 4, 2),
    card("c", "assault", "selten", null, 3),
    card("d", "original", "legendaer", 2, 4),
    card("e", "ripper", "selten", 1, 5),
  ];
  const show = (choice: Partial<Parameters<typeof arrangeCards>[1]>) =>
    arrangeCards(cards, { order: "rarest", rarity: "", photo: "", firstOwner: false, ...choice }, new Set(["a", "e"]), (c) => c.varietyId)
      .map((c) => c.id).join("");
  expect(show({})).toBe("debca");
  expect(show({ order: "newest" })).toBe("edcba");
  expect(show({ order: "number" })).toBe("eadbc");
  expect(show({ order: "name" })).toBe("cbdae");
  expect(show({ rarity: "selten", order: "number" })).toBe("ebc");
  expect(show({ firstOwner: true })).toBe("ea");
  expect(show({ photo: "with", rarity: "selten", firstOwner: true })).toBe("e");
  expect(show({ photo: "without" })).toBe("dbc");
  expect(show({ photo: "with", rarity: "legendaer" })).toBe("");
});

test("jede Sorte hat eine gezeichnete Dose", () => {
  expect(Object.keys(CAN_DESIGNS).sort()).toEqual(list.map((v) => v.id).sort());
  for (const [, , motif] of Object.values(CAN_DESIGNS)) expect(MOTIFS, motif).toHaveProperty(motif);
  for (const id of [...Object.keys(CAN_DESIGNS), "neue-sorte"]) expect(canSvg(id, "#123456")).not.toMatch(/undefined|NaN/);
});
