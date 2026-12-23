import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { beforeEach, expect, test } from "vitest";
import { openDatabase } from "../server/db";
import { Game } from "../server/game";
import { Operator } from "../server/operator";

const WHITE = { id: "white", name: "White", color: "#fff", mg100: 32, barcodes: [] };
const DAY1 = Date.parse("2026-12-24T12:00:00Z");
const DAY2 = Date.parse("2026-12-25T12:00:00Z");
let db: DatabaseSync;
let game: Game;
let operator: Operator;
beforeEach(() => {
  db = openDatabase(":memory:");
  game = new Game(db, () => [WHITE], () => 0);
  operator = new Operator(db);
  for (const id of ["a", "b"]) game.ensureUser(id, id);
});
const days = () => db.prepare("SELECT * FROM days ORDER BY day").all().map((row) => ({ ...row }));

test("zählt jeden Nutzer einmal am Tag und merkt sich den ersten Tag", () => {
  for (const now of [DAY1, DAY1 + 1000, DAY2]) operator.visit("a", now);
  operator.visit("b", DAY2);
  operator.visit("fremd", DAY2);
  expect(days()).toEqual([
    { day: "2026-12-24", active: 1, joined: 1, gone: 0, scans: 0, packs: 0 },
    { day: "2026-12-25", active: 2, joined: 1, gone: 0, scans: 0, packs: 0 },
  ]);
  expect({ ...db.prepare("SELECT joined, seen FROM users WHERE id = 'a'").get() }).toEqual({ joined: "2026-12-24", seen: "2026-12-25" });
});

test("Zahlen bleiben nach dem Löschen des Kontos, das Feedback nicht", () => {
  const id = randomUUID();
  const scan = { id, barcode: null, varietyId: "white", custom: null, ml: 500, drunk: true, scannedAt: DAY1, backfill: false };
  operator.visit("a", DAY1);
  for (let i = 0; i < 2; i++) game.recordScan("a", scan, DAY1); // doppelt geschickt zählt einmal
  for (let i = 0; i < 2; i++) game.openPack("a", id, DAY1);
  operator.send("a", { id: randomUUID(), text: "Hallo" }, "Handy", DAY1);
  game.deleteAccount("a", DAY1);
  expect(days()).toEqual([{ day: "2026-12-24", active: 1, joined: 1, gone: 1, scans: 1, packs: 1 }]);
  expect(db.prepare("SELECT COUNT(*) AS n FROM feedback").get()!.n).toBe(0);
});

test("Feedback liest nur der Betreiber", () => {
  db.exec("UPDATE users SET admin = 1 WHERE id = 'b'");
  const message = { id: randomUUID(), text: "  Der Scanner hängt  " };
  operator.send("a", message, "Handy", DAY1);
  operator.send("a", message, "Handy", DAY1); // nochmal nach Verbindungsabbruch
  expect(() => operator.list("a")).toThrow("Das gibt es hier nicht.");
  expect(() => operator.finish("a", message.id)).toThrow("Das gibt es hier nicht.");
  expect([operator.inbox("a"), operator.inbox("b")]).toEqual([null, 1]);
  expect(operator.list("b")).toEqual([
    { id: message.id, name: "a", avatar: null, text: "Der Scanner hängt", device: "Handy", at: DAY1, done: false },
  ]);
  operator.finish("b", message.id);
  expect([operator.inbox("b"), operator.list("b")[0]!.done]).toEqual([0, true]);
});

test("leeres, zu langes und zu viel Feedback wird abgelehnt", () => {
  const send = (text: string, now = DAY1) => operator.send("a", { id: randomUUID(), text }, "", now);
  for (const text of ["", "   ", "x".repeat(2001)]) expect(() => send(text)).toThrow("Zeichen");
  for (let i = 0; i < 20; i++) send("ok");
  expect(() => send("noch eins")).toThrow("morgen");
  send("am nächsten Tag", DAY2 + 1);
});
