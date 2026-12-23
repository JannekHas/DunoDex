import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../server/db";
import { Game } from "../server/game";
import type { ScanInput, Variety } from "../shared/types";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const HOUR = 3_600_000;
const VARIETIES: Variety[] = [
  { id: "white", name: "White", color: "#fff", mg100: 32, barcodes: [{ code: "4006381333931", ml: 500 }] },
  { id: "red", name: "Red", color: "#f00", mg100: 30, barcodes: [] },
];
const scan = (extra: Partial<ScanInput> = {}): ScanInput => ({
  id: randomUUID(), barcode: "4006381333931", varietyId: "white", custom: null,
  ml: 500, drunk: true, scannedAt: NOW, backfill: false, ...extra,
});

let game: Game;
let roll = 0;
beforeEach(() => {
  roll = 0;
  game = new Game(openDatabase(":memory:"), () => VARIETIES, () => roll);
  game.ensureUser("j", "Jannek");
  game.ensureUser("m", "Toni");
});
/** Zieht eine Karte an einem eigenen Tag, damit das Limit nicht stört. */
let dayOffset = 0;
const draw = (user = "j", rolled = 0, varietyId = "white") => {
  const now = NOW + ++dayOffset * 24 * HOUR;
  const input = scan({ varietyId, scannedAt: now });
  expect(game.recordScan(user, input, now).pack).toBe(true);
  roll = rolled;
  return game.openPack(user, input.id);
};

describe("Tageslimit", () => {
  it("gibt 2 Packs am Tag und zählt weiter Koffein", () => {
    expect([1, 2, 3].map(() => game.recordScan("j", scan(), NOW).pack)).toEqual([true, true, false]);
    const state = game.state("j", NOW);
    expect(state.entries).toHaveLength(3);
    expect(state.packsToday).toBe(2);
    expect(game.recordScan("m", scan(), NOW).pack).toBe(true);
  });
  it("zählt den Scan-Zeitpunkt, nicht die Ankunft", () => {
    game.recordScan("j", scan(), NOW);
    game.recordScan("j", scan(), NOW);
    expect(game.recordScan("j", scan({ scannedAt: NOW - 24 * HOUR }), NOW).pack).toBe(true);
    expect(game.recordScan("j", scan({ scannedAt: NOW - 24 * HOUR }), NOW).pack).toBe(true);
    expect(game.recordScan("j", scan({ scannedAt: NOW - 24 * HOUR }), NOW).pack).toBe(false);
  });
  it("gibt nach mehr als 48 Stunden kein Pack", () => {
    expect(game.recordScan("j", scan({ scannedAt: NOW - 48 * HOUR }), NOW).pack).toBe(true);
    expect(game.recordScan("j", scan({ scannedAt: NOW - 48 * HOUR - 1 }), NOW).pack).toBe(false);
  });
  it("lässt sich nicht mit einer vorgestellten Uhr umgehen", () => {
    for (const days of [0, 0, 1, 2]) game.recordScan("j", scan({ scannedAt: NOW + days * 24 * HOUR }), NOW);
    expect(game.state("j", NOW).packs).toHaveLength(2);
  });
  it("wertet denselben Scan nur einmal", () => {
    const input = scan();
    expect(game.recordScan("j", input, NOW)).toEqual({ pack: true });
    expect(game.recordScan("j", input, NOW)).toEqual({ pack: true });
    expect(game.state("j", NOW).entries).toHaveLength(1);
    expect(() => game.recordScan("m", input, NOW)).toThrow();
  });
  it("Löschen gibt keinen Zug zurück und lässt das Pack da", () => {
    const input = scan();
    game.recordScan("j", input, NOW);
    game.recordScan("j", scan(), NOW);
    game.deleteEntry("m", input.id);
    expect(game.state("j", NOW).entries).toHaveLength(2);
    game.deleteEntry("j", input.id);
    expect(game.state("j", NOW).entries).toHaveLength(1);
    expect(game.state("j", NOW).packs).toHaveLength(2);
    expect(game.recordScan("j", scan(), NOW).pack).toBe(false);
  });
});

describe("Einträge", () => {
  it("nicht getrunken gibt trotzdem ein Pack", () => {
    expect(game.recordScan("j", scan({ drunk: false }), NOW).pack).toBe(true);
  });
  it("Nachtragen gibt kein Pack und geht nur für früher", () => {
    expect(game.recordScan("j", scan({ backfill: true, scannedAt: NOW - 30 * HOUR }), NOW).pack).toBe(false);
    expect(() => game.recordScan("j", scan({ backfill: true }), NOW)).toThrow();
  });
  it("fehlende Sorte zählt nur Koffein", () => {
    const input = scan({ varietyId: null, custom: { name: "Neu", mg: 150 } });
    expect(game.recordScan("j", input, NOW).pack).toBe(false);
    expect(game.state("j", NOW).entries[0]).toMatchObject({ customName: "Neu", mg: 150 });
  });
  it("rechnet Koffein nach Sorte und Größe", () => {
    game.recordScan("j", scan({ varietyId: "red", ml: 250 }), NOW);
    expect(game.state("j", NOW).entries[0]!.mg).toBe(75);
  });
  it("lehnt Unsinn ab", () => {
    expect(() => game.recordScan("j", scan({ id: "x" }), NOW)).toThrow();
    expect(() => game.recordScan("j", scan({ ml: -5 }), NOW)).toThrow();
    expect(() => game.recordScan("j", scan({ varietyId: "gibtsnicht" }), NOW)).toThrow();
    expect(() => game.recordScan("j", scan({ varietyId: null }), NOW)).toThrow();
    expect(game.state("j", NOW).entries).toHaveLength(0);
  });
});

describe("Packs öffnen", () => {
  it("liefert bei Wiederholung dieselbe Karte", () => {
    const input = scan();
    game.recordScan("j", input, NOW);
    const first = game.openPack("j", input.id);
    roll = 999;
    expect(game.openPack("j", input.id)).toEqual(first);
    expect(game.state("j", NOW).cards).toHaveLength(1);
    expect(() => game.openPack("m", input.id)).toThrow();
  });
  it("Pechschutz: die sechste Karte ist mindestens ungewöhnlich, über alle Sorten", () => {
    const drawn = [1, 2, 3, 4, 5, 6, 7].map((i) => draw("j", 0, i % 2 ? "white" : "red").rarity);
    expect(drawn).toEqual([...Array(5).fill("gewoehnlich"), "ungewoehnlich", "gewoehnlich"]);
  });
  it("Sorte ändern geht nur vor dem Öffnen", () => {
    const input = scan();
    game.recordScan("j", input, NOW);
    game.changeVariety("j", input.id, "red");
    expect(game.openPack("j", input.id).varietyId).toBe("red");
    expect(() => game.changeVariety("j", input.id, "white")).toThrow();
  });
});

describe("Nummern", () => {
  it("zählt je Sorte und Rarität über alle Nutzer", () => {
    expect([draw("j"), draw("m"), draw("j")].map((card) => card.number)).toEqual([1, 2, 3]);
    expect(draw("j", 0, "red").number).toBe(1);
    expect(draw("m", 700).number).toBe(1);
    expect(game.state("m", NOW).firstOwners).toContainEqual({ varietyId: "white", rarity: "gewoehnlich", name: "Jannek" });
  });
  it("vergibt über zwei Verbindungen nie dieselbe Nummer", () => {
    const folder = mkdtempSync(join(tmpdir(), "dunodex-"));
    const dbs = [1, 2].map(() => openDatabase(join(folder, "test.db")));
    try {
      const games = dbs.map((db) => new Game(db, () => VARIETIES, () => 0));
      const numbers: (number | null)[] = [];
      for (let i = 0; i < 20; i++) {
        const own = games[i % 2]!;
        own.ensureUser(`u${i}`, "Test");
        const input = scan();
        own.recordScan(`u${i}`, input, NOW);
        numbers.push(own.openPack(`u${i}`, input.id).number);
      }
      expect(numbers).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    } finally {
      dbs.forEach((db) => db.close());
      rmSync(folder, { recursive: true });
    }
  });
});

describe("Verschmelzen", () => {
  const five = (rolled = 0) => Array.from({ length: 5 }, () => draw("j", rolled).id);
  it("macht aus 5 eine Trade-Up-Karte ohne Nummer", () => {
    const cardIds = five();
    const input = { id: randomUUID(), cardIds };
    const card = game.fuse("j", input, NOW);
    expect(card).toMatchObject({ rarity: "ungewoehnlich", number: null, varietyId: "white" });
    expect(game.fuse("j", input, NOW)).toEqual(card);
    const state = game.state("j", NOW);
    expect(state.cards).toHaveLength(1);
    expect(state.discovered.white!.sort()).toEqual(["gewoehnlich", "ungewoehnlich"]);
    expect(state.firstOwners.map((owner) => owner.rarity)).toEqual(["gewoehnlich"]);
    expect(draw("m").number).toBe(6);
  });
  it("lehnt falsche Auswahl ab und verbraucht dabei nichts", () => {
    const ids = five();
    const other = draw("j", 700).id;
    const fuse = (cardIds: string[], user = "j") => () => game.fuse(user, { id: randomUUID(), cardIds }, NOW);
    expect(fuse(ids.slice(0, 4))).toThrow();
    expect(fuse([...ids.slice(0, 4), ids[0]!])).toThrow();
    expect(fuse([...ids.slice(0, 4), other])).toThrow();
    expect(fuse(ids, "m")).toThrow();
    expect(game.state("j", NOW).cards).toHaveLength(6);
  });
  it("macht aus Episch kein Legendär", () => {
    const ids = five(960);
    expect(() => game.fuse("j", { id: randomUUID(), cardIds: ids }, NOW)).toThrow();
  });
});

describe("Barcodes lernen", () => {
  const CODE = "9120054811634";
  const known = (user: string) =>
    game.state(user, NOW).varieties.find((v) => v.barcodes.some((b) => b.code === CODE));
  const pick = (user: string, varietyId: string, extra: Partial<ScanInput> = {}) => {
    const input = scan({ barcode: CODE, varietyId, ...extra });
    game.recordScan(user, input, NOW);
    return input;
  };
  beforeEach(() => ["a", "b", "c"].forEach((id) => game.ensureUser(id, id)));

  it("erkennt die Dose nach der ersten Wahl bei allen, samt Größe", () => {
    expect(known("m")).toBeUndefined();
    pick("j", "red", { ml: 330 });
    expect(known("m")?.id).toBe("red");
    expect(known("m")?.barcodes).toContainEqual({ code: CODE, ml: 330 });
  });
  it("Mehrheit gewinnt, für einen selbst zählt die eigene Wahl", () => {
    pick("j", "red");
    pick("a", "white");
    expect(known("m")?.id).toBe("red");
    expect(known("a")?.id).toBe("white");
    pick("b", "white");
    expect(known("m")?.id).toBe("white");
    expect(known("j")?.id).toBe("red");
  });
  it("mehrfaches Scannen zählt nur als eine Stimme", () => {
    for (let i = 0; i < 5; i++) pick("a", "red");
    pick("b", "white");
    pick("c", "white");
    expect(known("m")?.id).toBe("white");
  });
  it("lernt aus der Korrektur vor dem Öffnen", () => {
    const input = pick("j", "red");
    game.changeVariety("j", input.id, "white");
    expect(known("m")?.id).toBe("white");
  });
  it("die gepflegte Liste geht vor, fehlende Sorten werden nicht gelernt", () => {
    game.recordScan("j", scan({ varietyId: "red" }), NOW);
    const owners = game.state("j", NOW).varieties.filter((v) => v.barcodes.some((b) => b.code === "4006381333931"));
    expect(owners.map((v) => v.id)).toEqual(["white"]);
    game.recordScan("j", scan({ barcode: CODE, varietyId: null, custom: { name: "Neu", mg: 1 } }), NOW);
    expect(known("j")).toBeUndefined();
  });
});

describe("Profil und Konto", () => {
  it("nimmt Namen nur einmal an, egal wie geschrieben", () => {
    game.setProfile("j", { name: " Jörg_1 ", avatar: "mond" });
    expect(game.state("j", NOW)).toMatchObject({ userName: "Jörg_1", avatar: "mond" });
    expect(() => game.setProfile("m", { name: "JÖRG_1", avatar: "mond" })).toThrow("gibt es schon");
    game.setProfile("j", { name: "jörg_1", avatar: "ufo" });
  });
  it("lehnt ungültige Namen und Avatare ab", () => {
    for (const name of ["ab", "a".repeat(21), "mit leer", "<b>x</b>", ""]) {
      expect(() => game.setProfile("j", { name, avatar: "mond" })).toThrow("Zeichen");
    }
    expect(() => game.setProfile("j", { name: "Jannek", avatar: "foto" })).toThrow("Avatar");
  });
  it("löscht alles Persönliche, die Nummern bleiben vergeben", () => {
    const first = draw("j");
    game.recordScan("j", scan({ barcode: "4000000000006" }), NOW);
    game.deleteAccount("j");
    expect(() => game.state("j", NOW)).toThrow("melde dich an");
    expect(first.number).toBe(1);
    expect(draw("m").number).toBe(2);
    const state = game.state("m", NOW);
    expect(state.firstOwners).toEqual([{ varietyId: "white", rarity: first.rarity, name: "" }]);
    expect(state.varieties[0]!.barcodes.map((b) => b.code)).toContain("4000000000006");
  });
});

describe("Einträge bearbeiten", () => {
  const edit = { varietyId: "white", custom: null, ml: 500, drunk: true };
  const first = () => game.state("j", NOW).entries[0]!;
  it("ändert Größe und Haken und rechnet das Koffein neu", () => {
    const input = scan();
    game.recordScan("j", input, NOW);
    game.editEntry("j", input.id, { ...edit, ml: 250, drunk: false });
    expect(first()).toMatchObject({ ml: 250, mg: 80, drunk: false, varietyId: "white", pack: true });
  });
  it("ändert die Sorte samt Pack nur, solange es zu ist", () => {
    const input = scan();
    game.recordScan("j", input, NOW);
    game.editEntry("j", input.id, { ...edit, varietyId: "red" });
    expect(first().mg).toBe(150);
    expect(game.openPack("j", input.id).varietyId).toBe("red");
    expect(() => game.editEntry("j", input.id, edit)).toThrow("steht jetzt fest");
    expect(() => game.editEntry("j", input.id, { ...edit, varietyId: null, custom: { name: "X", mg: 1 } })).toThrow();
    game.editEntry("j", input.id, { ...edit, varietyId: "red", ml: 330 });
    expect(first().ml).toBe(330);
  });
  it("Einträge ohne Pack dürfen jede Sorte bekommen", () => {
    const input = scan({ varietyId: null, custom: { name: "Neu", mg: 100 } });
    game.recordScan("j", input, NOW);
    game.editEntry("j", input.id, { ...edit, varietyId: null, custom: { name: "Anders", mg: 120 } });
    expect(first()).toMatchObject({ customName: "Anders", mg: 120, pack: false });
    game.editEntry("j", input.id, edit);
    expect(first()).toMatchObject({ varietyId: "white", customName: null, mg: 160 });
    expect(game.state("j", NOW).packs).toEqual([]);
  });
  it("fremde, gelöschte und unsinnige Angaben gehen nicht", () => {
    const input = scan();
    game.recordScan("j", input, NOW);
    expect(() => game.editEntry("m", input.id, edit)).toThrow();
    expect(() => game.editEntry("j", input.id, { ...edit, ml: 0 })).toThrow();
    expect(() => game.editEntry("j", input.id, { ...edit, varietyId: "gibtsnicht" })).toThrow();
    game.deleteEntry("j", input.id);
    expect(() => game.editEntry("j", input.id, edit)).toThrow();
  });
});
