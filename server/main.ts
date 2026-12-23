/** Startet den Server-Teil auf dem Root-Server. HTTPS und die Dateien der App übernimmt Caddy davor. */
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createApi } from "./api.ts";
import { Auth } from "./auth.ts";
import { openDatabase } from "./db.ts";
import { Friends } from "./friends.ts";
import { Game } from "./game.ts";
import { Operator } from "./operator.ts";
import { varietyList } from "./varieties.ts";

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} fehlt.`);
  return value;
}

const db = openDatabase(setting("DUNODEX_DB"));
const game = new Game(db, varietyList(fileURLToPath(new URL("sorten.json", import.meta.url))));
const auth = new Auth(db, {
  clientId: setting("GOOGLE_CLIENT_ID"),
  clientSecret: setting("GOOGLE_CLIENT_SECRET"),
  origin: setting("DUNODEX_ORIGIN"),
  driveKey: setting("DRIVE_KEY"),
});
const api = createApi(game, new Friends(db), new Operator(db), (req) => auth.currentUser(req));

const server = createServer((req, res) => {
  if (!req.url?.startsWith("/api/")) return void res.writeHead(404).end();
  req.url = req.url.slice("/api".length);
  const answer = async () => {
    if (!(await auth.handle(req, res))) await api(req, res);
  };
  answer().catch((error) => {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});
server.listen(Number(process.env.PORT ?? 3000), "127.0.0.1", () => console.log("DunoDex läuft."));

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
    server.closeIdleConnections();
  });
}
