import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApi } from "../server/api";
import { Operator } from "../server/operator";
import { openDatabase } from "../server/db";
import { Friends } from "../server/friends";
import { Game } from "../server/game";

const HOUR = 3_600_000;
const WHITE = { id: "white", name: "White", color: "#fff", mg100: 32, barcodes: [] };
let server: Server;
let base = "";
let game: Game;
let roll = 0;

/** Der Nutzer steht hier einfach im Kopf der Anfrage. Die echte Anmeldung prüft auth.test.ts. */
beforeEach(async () => {
  roll = 0;
  const db = openDatabase(":memory:");
  game = new Game(db, () => [WHITE], () => roll);
  for (const [id, name] of [["a", "Anna"], ["b", "Ben"], ["c", "Cleo"]] as const) {
    game.ensureUser(id, "");
    game.setProfile(id, { name, avatar: "mond" });
  }
  const api = createApi(game, new Friends(db), new Operator(db), (req) => (req.headers.user as string) ?? null);
  server = createServer((req, res) => void api(req, res));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => void server.close());

async function call(user: string, method: string, path: string, body?: unknown) {
  const response = await fetch(`${base}/${path}`, {
    method,
    headers: { ...(user && { user }), "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}
const circle = async (user: string) => (await call(user, "GET", "state")).data.circle;
const names = (people: { name: string }[]) => people.map((person) => person.name);
const befriend = async (a: string, b: string) =>
  expect((await call(b, "POST", `invites/${(await circle(a)).invite}`, {})).status).toBe(200);
const draw = (user: string, rolled = 0) => {
  const at = Date.now();
  const id = randomUUID();
  game.recordScan(user, { id, barcode: null, varietyId: "white", custom: null, ml: 500, drunk: true, scannedAt: at, backfill: false }, at);
  roll = rolled;
  return game.openPack(user, id);
};

test("Anfrage über den Namen muss angenommen werden", async () => {
  expect((await call("a", "POST", "friends", { name: " bEN " })).data).toEqual({ accepted: false });
  expect((await call("a", "POST", "friends", { name: "Ben" })).status).toBe(200); // nochmal ändert nichts
  expect(names((await circle("a")).outgoing)).toEqual(["Ben"]);
  expect(names((await circle("b")).incoming)).toEqual(["Anna"]);
  expect((await circle("a")).friends).toEqual([]);
  expect((await call("a", "GET", "friends/b")).status).toBe(404); // noch kein Einblick
  expect((await call("b", "GET", "friends/a")).status).toBe(404);
  expect((await call("a", "POST", "friends/b/accept", {})).status).toBe(404); // nicht selbst annehmen
  expect((await call("c", "POST", "friends/a/accept", {})).status).toBe(404);
  expect((await call("b", "POST", "friends/a/accept", {})).status).toBe(200);
  for (const [user, friend] of [["a", "Ben"], ["b", "Anna"]] as const) {
    const now = await circle(user);
    expect(names(now.friends)).toEqual([friend]);
    expect([now.incoming, now.outgoing]).toEqual([[], []]);
  }
  expect((await call("b", "POST", "friends", { name: "Anna" })).status).toBe(409);
});

test("fragen sich beide, sind sie sofort befreundet", async () => {
  await call("a", "POST", "friends", { name: "Ben" });
  expect((await call("b", "POST", "friends", { name: "Anna" })).data).toEqual({ accepted: true });
  expect(names((await circle("a")).friends)).toEqual(["Ben"]);
});

test("unbekannte Namen, ähnliche Namen und man selbst gehen nicht", async () => {
  expect((await call("a", "POST", "friends", { name: "Be" })).status).toBe(404);
  expect((await call("a", "POST", "friends", { name: "%" })).status).toBe(404);
  expect((await call("a", "POST", "friends", {})).status).toBe(404);
  expect((await call("a", "POST", "friends", { name: "Anna" })).status).toBe(400);
});

test("ablehnen und zurückziehen", async () => {
  await call("a", "POST", "friends", { name: "Ben" });
  await call("c", "DELETE", "friends/a"); // Fremde ändern nichts
  expect((await circle("b")).incoming).toHaveLength(1);
  await call("b", "DELETE", "friends/a");
  expect((await circle("a")).outgoing).toEqual([]);
  await call("a", "POST", "friends", { name: "Ben" });
  await call("a", "DELETE", "friends/b");
  expect((await circle("b")).incoming).toEqual([]);
});

test("Einladungslink: erst ansehen, dann annehmen", async () => {
  const { invite } = await circle("a");
  expect((await circle("a")).invite).toBe(invite);
  expect(invite).toMatch(/^[\w-]{22}$/);
  expect((await call("b", "GET", `invites/${invite}`)).data).toEqual({ id: "a", name: "Anna", avatar: "mond", relation: "none" });
  expect((await circle("a")).friends).toEqual([]);
  expect((await call("b", "POST", `invites/${invite}`, {})).data).toEqual({ id: "a", name: "Anna", avatar: "mond" });
  expect((await call("b", "POST", `invites/${invite}`, {})).status).toBe(200);
  expect(names((await circle("a")).friends)).toEqual(["Ben"]);
  expect((await call("b", "GET", `invites/${invite}`)).data.relation).toBe("friend");
  expect((await call("a", "GET", `invites/${invite}`)).data.relation).toBe("self");
  expect((await call("a", "POST", `invites/${invite}`, {})).status).toBe(400);
  expect((await call("b", "GET", "invites/geraten")).status).toBe(404);
});

test("der Link nimmt auch eine offene Anfrage mit", async () => {
  await call("b", "POST", "friends", { name: "Anna" });
  await befriend("a", "b");
  const now = await circle("a");
  expect([names(now.friends), now.incoming]).toEqual([["Ben"], []]);
});

test("nach dem Entfernen gilt der alte Link nicht mehr und das Album ist zu", async () => {
  const { invite } = await circle("a");
  await befriend("a", "b");
  expect((await call("b", "GET", "friends/a")).status).toBe(200);
  await call("a", "DELETE", "friends/b");
  expect((await circle("b")).friends).toEqual([]);
  expect((await call("b", "GET", "friends/a")).status).toBe(404);
  expect((await call("b", "POST", `invites/${invite}`, {})).status).toBe(404);
  expect((await circle("a")).invite).not.toBe(invite);
});

test("Freunde sehen nur Sorte, Rarität, Anzahl und beste Nummer", async () => {
  const card = draw("b");
  draw("a");
  await call("b", "POST", "scans", {
    id: randomUUID(), barcode: null, varietyId: null, custom: { name: "Geheim", mg: 777 }, ml: 500, drunk: true,
    scannedAt: Date.now() - 48 * HOUR, backfill: true,
  });
  await befriend("a", "b");
  const { data } = await call("a", "GET", "friends/b");
  expect(data).toEqual({ id: "b", name: "Ben", avatar: "mond", owned: [{ varietyId: "white", rarity: "gewoehnlich", count: 1, best: 1 }], showcase: [] });
  const { data: state } = await call("a", "GET", "state");
  expect(state.circle.friends).toEqual([{ id: "b", name: "Ben", avatar: "mond", varieties: 1 }]);
  for (const text of [JSON.stringify(data), JSON.stringify(state)]) {
    expect(text).not.toContain(card.id); // unter dieser Kennung liegt das Foto
    expect(text).not.toMatch(/Geheim|777/);
  }
});

test("verschmolzene Karten bleiben entdeckt, Trade-Up hat keine Nummer", async () => {
  const ids = [];
  for (let day = 5; day > 0; day--) {
    const at = Date.now() - day * 24 * HOUR;
    const id = randomUUID();
    game.recordScan("b", { id, barcode: null, varietyId: "white", custom: null, ml: 500, drunk: true, scannedAt: at, backfill: false }, at);
    ids.push(game.openPack("b", id).id);
  }
  game.fuse("b", { id: randomUUID(), cardIds: ids }, Date.now());
  await befriend("a", "b");
  const { owned } = (await call("a", "GET", "friends/b")).data;
  expect(owned).toContainEqual({ varietyId: "white", rarity: "gewoehnlich", count: 0, best: null });
  expect(owned).toContainEqual({ varietyId: "white", rarity: "ungewoehnlich", count: 1, best: null });
});

test("ein gelöschtes Konto verschwindet auch bei den Freunden", async () => {
  await befriend("a", "b");
  await call("c", "POST", "friends", { name: "Ben" });
  await call("b", "DELETE", "account");
  expect((await circle("a")).friends).toEqual([]);
  expect((await circle("c")).outgoing).toEqual([]);
});

test("ohne Anmeldung geht nichts", async () => {
  expect((await call("", "GET", "friends/a")).status).toBe(401);
  expect((await call("", "GET", "invites/x")).status).toBe(401);
});

test("Vitrine: nur eigene Karten, höchstens drei, Freunde sehen sie ohne Kennung und Uhrzeit", async () => {
  const [card, foreign] = [draw("b", 995), draw("a")];
  const put = async (user: string, cardIds: unknown) => (await call(user, "POST", "showcase", { cardIds })).status;
  expect(await put("b", [foreign.id])).toBe(409);
  expect(await put("b", ["1", "2", "3", "4"])).toBe(400);
  expect(await put("b", "x")).toBe(400);
  expect(await put("b", [card.id])).toBe(200);
  expect((await call("b", "GET", "state")).data.showcase).toEqual([card.id]);
  await befriend("a", "b");
  const { data } = await call("a", "GET", "friends/b");
  expect(data.showcase).toEqual([{ id: "", varietyId: "white", rarity: "legendaer", number: 1, date: expect.any(Number) }]);
  expect(new Date(data.showcase[0].date).toISOString()).toMatch(/T12:00:00.000Z$/);
  expect(await put("b", [])).toBe(200);
  expect((await call("a", "GET", "friends/b")).data.showcase).toEqual([]);
  await put("b", [card.id]);
  expect((await call("b", "DELETE", "account")).status).toBe(200);
});

test("verschmolzene Karten verlassen die Vitrine", async () => {
  const ids = [];
  for (let day = 5; day > 0; day--) {
    const at = Date.now() - day * 24 * HOUR;
    const id = randomUUID();
    game.recordScan("b", { id, barcode: null, varietyId: "white", custom: null, ml: 500, drunk: true, scannedAt: at, backfill: false }, at);
    ids.push(game.openPack("b", id).id);
  }
  await call("b", "POST", "showcase", { cardIds: ids.slice(0, 2) });
  game.fuse("b", { id: randomUUID(), cardIds: ids }, Date.now());
  expect((await call("b", "GET", "state")).data.showcase).toEqual([]);
});

test("Neues: eigene Karten und die der Freunde, von Fremden nichts", async () => {
  const [own, friends, stranger] = [draw("a"), draw("b"), draw("c")];
  expect((await call("a", "GET", "feed")).data).toHaveLength(1);
  await befriend("a", "b");
  await call("c", "POST", "friends", { name: "Anna" }); // nur angefragt
  const { data } = await call("a", "GET", "feed");
  expect(data.map((item: { person: { name: string }; card: { id: string; number: number } }) => [item.person.name, item.card.id, item.card.number]))
    .toEqual([["Ben", "", 2], ["Anna", own.id, 1]]);
  const text = JSON.stringify(data);
  for (const card of [friends, stranger]) expect(text).not.toContain(card.id);
  expect(text).not.toMatch(/mg|drunk/);
  for (const { card } of data) expect(new Date(card.date).toISOString()).toMatch(/T12:00:00.000Z$/);
  await call("a", "DELETE", "friends/b");
  expect((await call("a", "GET", "feed")).data).toHaveLength(1);
});
