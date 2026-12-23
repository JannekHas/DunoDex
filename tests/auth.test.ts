import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApi } from "../server/api";
import { Operator } from "../server/operator";
import { Auth } from "../server/auth";
import { openDatabase } from "../server/db";
import { Friends } from "../server/friends";
import { Game } from "../server/game";

let server: Server;
let base = "";
let claims: Record<string, unknown> = {};
let sent: URLSearchParams | null = null;
const KEY = Buffer.alloc(32, 7).toString("base64url");
const DRIVE = "https://www.googleapis.com/auth/drive.file";
let database: ReturnType<typeof openDatabase>;
/** Was Google neben dem id_token liefert, und welche Adressen gefragt wurden. */
let extra: Record<string, unknown> = {};
let refused = "";
let asked: string[] = [];

/** Spielt Google: liefert ein Token mit den Angaben aus claims. */
const google = (async (url: string, init: RequestInit) => {
  sent = init.body as URLSearchParams;
  asked.push(new URL(url).pathname);
  if (refused) return Response.json({ error: refused }, { status: 400 });
  const token = `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x`;
  return new Response(JSON.stringify({ id_token: token, ...extra }), { status: 200 });
}) as unknown as typeof fetch;

beforeEach(async () => {
  database = openDatabase(":memory:");
  [extra, refused, asked] = [{}, "", []];
  const auth = new Auth(database, { clientId: "app", clientSecret: "geheim", origin: "https://dunodex.test", driveKey: KEY }, google);
  const api = createApi(new Game(database, () => []), new Friends(database), new Operator(database), (req) => auth.currentUser(req));
  server = createServer(async (req, res) => {
    if (!(await auth.handle(req, res))) await api(req, res);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sent = null;
});
afterEach(() => void server.close());

const call = (path: string, cookie = "", init: RequestInit = {}) =>
  fetch(base + path, { redirect: "manual", ...init, headers: { cookie, "content-type": "application/json" } });
const cookieOf = (response: Response, name: string) =>
  response.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0] ?? "";

async function begin() {
  const response = await call("/login");
  return { query: new URL(response.headers.get("location")!).searchParams, cookie: cookieOf(response, "__Host-dunodex-login") };
}
async function login(sub: string, change: Record<string, unknown> = {}) {
  const { query, cookie } = await begin();
  claims = { iss: "https://accounts.google.com", aud: "app", sub, nonce: query.get("nonce"), exp: Date.now() / 1000 + 60, ...change };
  const response = await call(`/login/google?code=c&state=${query.get("state")}`, cookie);
  return { location: response.headers.get("location"), session: cookieOf(response, "__Host-dunodex") };
}
const state = async (session: string) => (await (await call("/state", session)).json()) as { userId: string; userName: string };

test("ohne Anmeldung gibt es nichts", async () => {
  expect((await call("/state")).status).toBe(401);
  expect((await call("/state", "__Host-dunodex=geraten")).status).toBe(401);
});
test("fragt Google nur nach der Kennung", async () => {
  const { query } = await begin();
  expect(query.get("scope")).toBe("openid");
  expect(query.get("redirect_uri")).toBe("https://dunodex.test/api/login/google");
});
test("dasselbe Google-Konto ist immer derselbe Nutzer, ein anderes nicht", async () => {
  const [a, again, b] = [await login("1"), await login("1"), await login("2")];
  expect(a.location).toBe("https://dunodex.test/#/home");
  expect(sent!.get("code_verifier")).toBeTruthy();
  expect((await state(a.session)).userId).toBe((await state(again.session)).userId);
  expect((await state(a.session)).userId).not.toBe((await state(b.session)).userId);
  expect((await state(a.session)).userName).toBe("");
});
test.each([
  ["fremde App", { aud: "andere" }],
  ["falscher Aussteller", { iss: "https://example.test" }],
  ["falsche Nonce", { nonce: "x" }],
  ["abgelaufen", { exp: 1 }],
])("lehnt Token ab: %s", async (_name, change) => {
  const { location, session } = await login("1", change);
  expect(location).toBe("https://dunodex.test/#/anmeldung-fehler");
  expect(session).toBe("");
});
test("falscher state oder fehlendes Cookie: Google wird gar nicht gefragt", async () => {
  const { query, cookie } = await begin();
  for (const [s, c] of [["falsch", cookie], [query.get("state"), ""]]) {
    expect((await call(`/login/google?code=c&state=${s}`, c!)).headers.get("location")).toContain("anmeldung-fehler");
  }
  expect(sent).toBeNull();
});
test("Abmelden beendet nur diese Sitzung", async () => {
  const [a, b] = [await login("1"), await login("1")];
  await call("/logout", a.session, { method: "POST" });
  expect((await call("/state", a.session)).status).toBe(401);
  expect((await call("/state", b.session)).status).toBe(200);
});
test("Konto löschen beendet alle Sitzungen, danach beginnt man neu", async () => {
  const [a, b] = [await login("1"), await login("1")];
  const before = (await state(a.session)).userId;
  expect((await call("/account", a.session, { method: "DELETE" })).status).toBe(200);
  expect((await call("/state", b.session)).status).toBe(401);
  expect((await state((await login("1")).session)).userId).not.toBe(before);
});
test("nach 180 Tagen ohne Besuch ist man abgemeldet", async () => {
  database = openDatabase(":memory:");
  const auth = new Auth(database, { clientId: "", clientSecret: "", origin: "", driveKey: KEY });
  database.exec("INSERT INTO users (id, name) VALUES ('u', '')");
  const { createHash } = await import("node:crypto");
  database.prepare("INSERT INTO sessions VALUES (?, 'u', 0)").run(createHash("sha256").update("t").digest("base64url"));
  const req = { headers: { cookie: "__Host-dunodex=t" } } as never;
  const day = 86_400_000;
  expect(auth.currentUser(req, 179 * day)).toBe("u"); // verlängert
  expect(auth.currentUser(req, 358 * day)).toBe("u");
  expect(auth.currentUser(req, 539 * day)).toBeNull();
});

const json = async (response: Promise<Response>) => (await response).json() as Promise<Record<string, unknown>>;
const post = { method: "POST" };
async function connect(session: string, sub: string, tokens: Record<string, unknown> = {}) {
  const response = await call("/drive/connect", session);
  const query = new URL(response.headers.get("location")!).searchParams;
  claims = { iss: "https://accounts.google.com", aud: "app", sub, nonce: query.get("nonce"), exp: Date.now() / 1000 + 60 };
  extra = { refresh_token: "dauer", scope: `openid ${DRIVE}`, access_token: "kurz", expires_in: 3599, ...tokens };
  const back = await call(`/login/google?code=c&state=${query.get("state")}`, `${session}; ${cookieOf(response, "__Host-dunodex-login")}`);
  return { query, location: back.headers.get("location") };
}
const drive = async (session: string) => (await json(call("/state", session))).drive;

test("Drive verbinden: nur eigene Dateien, Schlüssel liegt verschlüsselt", async () => {
  const { session } = await login("1");
  expect(await drive(session)).toBe(false);
  expect(await json(call("/drive/token", session, post))).toEqual({ token: null });
  const { query, location } = await connect(session, "1");
  expect(query.get("scope")).toBe(`openid ${DRIVE}`);
  expect(location).toContain("#/drive-verbunden");
  expect(await drive(session)).toBe(true);
  const { drive_token } = database.prepare("SELECT drive_token FROM users").get() as { drive_token: string };
  expect(Buffer.from(drive_token, "base64url").toString()).not.toContain("dauer");
  expect(await json(call("/drive/token", session, post))).toEqual({ token: "kurz", seconds: 3599 });
  expect(sent!.get("refresh_token")).toBe("dauer");
});
test("Drive bleibt aus: anderes Google-Konto, Häkchen fehlt oder abgelehnt", async () => {
  const { session } = await login("1");
  expect((await connect(session, "2")).location).toContain("#/drive-fehler");
  expect((await connect(session, "1", { scope: "openid" })).location).toContain("#/drive-fehler");
  expect(await drive(session)).toBe(false);
});
test("bei Google entzogen: Drive ist getrennt, bei einer Störung nicht", async () => {
  const { session } = await login("1");
  await connect(session, "1");
  refused = "internal_failure";
  expect((await call("/drive/token", session, post)).status).toBe(502);
  expect(await drive(session)).toBe(true);
  refused = "invalid_grant";
  expect(await json(call("/drive/token", session, post))).toEqual({ token: null });
  expect(await drive(session)).toBe(false);
});
test("Trennen und Konto löschen entziehen den Zugriff bei Google", async () => {
  const { session } = await login("1");
  await connect(session, "1");
  await call("/drive/disconnect", session, post);
  expect(asked.at(-1)).toBe("/revoke");
  expect(await drive(session)).toBe(false);
  await connect(session, "1");
  asked = [];
  await call("/account", session, { method: "DELETE" });
  expect(asked).toEqual(["/revoke"]);
});
test("Drive-Wege brauchen eine Anmeldung", async () => {
  expect((await call("/drive/token", "", post)).status).toBe(401);
  expect((await call("/drive/connect")).headers.get("location")).toBe("https://dunodex.test/#/home");
});
