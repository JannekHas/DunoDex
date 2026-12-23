/** Sichert die Datenbank im laufenden Betrieb und hebt die letzten 14 Tage auf. Startet täglich per systemd. */
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const KEEP = 14;
const { DUNODEX_DB: file, DUNODEX_BACKUPS: folder } = process.env;
if (!file || !folder) throw new Error("DUNODEX_DB oder DUNODEX_BACKUPS fehlt.");

const target = join(folder, `dunodex-${new Date().toISOString().slice(0, 10)}.db`);
rmSync(target, { force: true });
const db = new DatabaseSync(file, { readOnly: true });
db.prepare("VACUUM INTO ?").run(target);
db.close();

const copy = new DatabaseSync(target, { readOnly: true });
const { integrity_check: result } = copy.prepare("PRAGMA integrity_check").get() as { integrity_check: string };
copy.close();
if (result !== "ok") throw new Error(`Das Backup ist beschädigt: ${result}`);

const backups = readdirSync(folder).filter((name) => /^dunodex-\d{4}-\d\d-\d\d\.db$/.test(name)).sort();
for (const name of backups.slice(0, -KEEP)) rmSync(join(folder, name));
console.log(`Gesichert: ${target}`);
