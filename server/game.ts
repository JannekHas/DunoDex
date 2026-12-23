import { randomInt } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  FUSE_COUNT, LATE_LIMIT_MS, PACKS_PER_DAY, RARITIES, SHOWCASE_SIZE,
  caffeineFor, dayKey, fuseResult, nextCommonsInRow, pickRarity, type Rarity,
} from "../shared/rules.ts";
import { AVATAR_IDS, NAME_RULE, cleanName, isValidName, type AvatarId } from "../shared/profile.ts";
import type { Card, Entry, EntryEdit, FuseInput, Pack, ScanInput, State, Variety } from "../shared/types.ts";
import { count } from "./db.ts";

/** Fehler, den die App dem Nutzer zeigen darf. */
export class GameError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Besitzer aller Karten, deren Konto gelöscht wurde. */
const DELETED = "geloescht";

type Row = Record<string, string | number | null>;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const toCard = (row: Row): Card => ({
  id: row.id as string,
  varietyId: row.variety_id as string,
  rarity: row.rarity as Rarity,
  number: row.number as number | null,
  date: row.date as number,
});

export class Game {
  private readonly db: DatabaseSync;
  private readonly varieties: () => Variety[];
  private readonly roll: () => number;
  constructor(db: DatabaseSync, varieties: () => Variety[], roll: () => number = () => randomInt(1000)) {
    this.db = db;
    this.varieties = varieties;
    this.roll = roll;
  }

  ensureUser(id: string, name: string): void {
    this.db.prepare("INSERT INTO users (id, name) VALUES (?, ?) ON CONFLICT DO NOTHING").run(id, name);
  }

  state(user: string, now: number): Omit<State, "circle" | "inbox"> {
    const all = (sql: string, ...args: (string | number)[]) =>
      this.db.prepare(sql).all(...args) as Row[];
    const profile = this.get("SELECT name, avatar, drive_token IS NOT NULL AS drive FROM users WHERE id = ?", user);
    if (!profile) throw new GameError(401, "Bitte melde dich an.");
    const today = dayKey(now);
    const discovered: Record<string, Rarity[]> = {};
    for (const row of all("SELECT DISTINCT variety_id, rarity FROM cards WHERE user_id = ?", user)) {
      (discovered[row.variety_id as string] ??= []).push(row.rarity as Rarity);
    }
    return {
      userId: user,
      userName: profile.name as string,
      avatar: profile.avatar as AvatarId | null,
      drive: profile.drive === 1,
      varieties: this.withLearned(user),
      entries: all("SELECT * FROM entries WHERE user_id = ? AND deleted = 0 ORDER BY at DESC", user).map(
        (row): Entry => ({
          id: row.id as string,
          varietyId: row.variety_id as string | null,
          customName: row.custom_name as string | null,
          ml: row.ml as number,
          mg: row.mg as number,
          drunk: row.drunk === 1,
          at: row.at as number,
          day: row.day as string,
          pack: row.got_pack === 1,
        }),
      ),
      packs: all(
        "SELECT * FROM packs WHERE user_id = ? AND opened = 0 ORDER BY scanned_at", user,
      ).map((row): Pack => ({
        id: row.id as string,
        varietyId: row.variety_id as string,
        scannedAt: row.scanned_at as number,
      })),
      packsToday: this.packsOn(user, today),
      today,
      cards: all(
        "SELECT * FROM cards WHERE user_id = ? AND consumed = 0 ORDER BY rowid DESC", user,
      ).map(toCard),
      discovered,
      showcase: all("SELECT card_id FROM showcase WHERE user_id = ? ORDER BY slot", user).map((row) => row.card_id as string),
      firstOwners: all(
        "SELECT c.variety_id, c.rarity, u.name FROM cards c JOIN users u ON u.id = c.user_id WHERE c.number = 1",
      ).map((row) => ({
        varietyId: row.variety_id as string,
        rarity: row.rarity as Rarity,
        name: row.name as string,
      })),
    };
  }

  /** Benutzername und Avatar. Der Name darf auch in anderer Schreibweise nicht doppelt vorkommen. */
  setProfile(user: string, input: { name: string; avatar: string }): void {
    const name = cleanName(String(input.name));
    if (!isValidName(name)) throw new GameError(400, `Der Name braucht ${NAME_RULE}.`);
    if (!AVATAR_IDS.some((id) => id === input.avatar)) throw new GameError(400, "Bitte wähle einen Avatar.");
    const key = name.toLowerCase();
    this.transaction(() => {
      if (this.get("SELECT 1 FROM users WHERE name_key = ? AND id <> ?", key, user)) {
        throw new GameError(409, "Diesen Namen gibt es schon.");
      }
      this.run("UPDATE users SET name = ?, name_key = ?, avatar = ? WHERE id = ?", name, key, input.avatar, user);
    });
  }

  /** Ersetzt die ganze Vitrine. Nur eigene Karten, die es noch gibt. */
  setShowcase(user: string, cardIds: unknown): void {
    const ids = Array.isArray(cardIds) ? [...new Set(cardIds.map(String))] : null;
    if (!ids || ids.length > SHOWCASE_SIZE) throw new GameError(400, `In die Vitrine passen ${SHOWCASE_SIZE} Karten.`);
    this.transaction(() => {
      this.run("DELETE FROM showcase WHERE user_id = ?", user);
      for (const [slot, id] of ids.entries()) {
        if (!this.get("SELECT 1 FROM cards WHERE id = ? AND user_id = ? AND consumed = 0", id, user)) {
          throw new GameError(409, "Eine der Karten ist nicht mehr da.");
        }
        this.run("INSERT INTO showcase (card_id, user_id, slot) VALUES (?,?,?)", id, user, slot);
      }
    });
  }

  /** Löscht alles Persönliche. Nummerierte Karten bleiben ohne Namen und Datum, damit ihre Nummern vergeben bleiben. */
  deleteAccount(user: string, now = Date.now()): void {
    this.transaction(() => {
      this.run("INSERT INTO users (id, name) VALUES (?, '') ON CONFLICT DO NOTHING", DELETED);
      this.run("DELETE FROM showcase WHERE user_id = ?", user);
      this.run("DELETE FROM cards WHERE user_id = ? AND number IS NULL", user);
      this.run("UPDATE cards SET user_id = ?, date = 0 WHERE user_id = ?", DELETED, user);
      this.run("UPDATE OR IGNORE barcode_votes SET user_id = ?, scan_id = '', at = 0 WHERE user_id = ?", DELETED, user);
      for (const table of ["barcode_votes", "packs", "entries", "sessions", "feedback"]) {
        this.run(`DELETE FROM ${table} WHERE user_id = ?`, user);
      }
      this.run("DELETE FROM friendships WHERE ? IN (from_id, to_id)", user);
      this.run("DELETE FROM users WHERE id = ?", user);
      count(this.db, "gone", now);
    });
  }

  /** Speichert einen Scan und vergibt ein Pack, wenn das Tageslimit es erlaubt. */
  recordScan(user: string, input: ScanInput, now: number): { pack: boolean } {
    checkId(input.id);
    return this.transaction(() => {
      // Kommt derselbe Scan nach einem Verbindungsabbruch nochmal, gilt das erste Ergebnis.
      const known = this.get("SELECT user_id, got_pack FROM entries WHERE id = ?", input.id);
      if (known) {
        if (known.user_id !== user) throw new GameError(409, "Dieser Eintrag gehört jemand anderem.");
        return { pack: known.got_pack === 1 };
      }

      const { variety, customName, mg } = this.checkCan(input);
      if (!Number.isFinite(input.scannedAt)) throw new GameError(400, "Der Zeitpunkt fehlt.");

      const at = Math.min(Math.round(input.scannedAt), now); // falsch gehende Handyuhr
      const day = dayKey(at);
      if (input.backfill && day >= dayKey(now)) {
        throw new GameError(400, "Nachtragen geht nur für frühere Tage.");
      }
      const pack =
        variety !== null &&
        !input.backfill &&
        now - at <= LATE_LIMIT_MS &&
        this.packsOn(user, day) < PACKS_PER_DAY;

      this.run(
        "INSERT INTO entries (id, user_id, variety_id, custom_name, ml, mg, drunk, at, day, got_pack) VALUES (?,?,?,?,?,?,?,?,?,?)",
        input.id, user, variety?.id ?? null, customName, input.ml, mg, input.drunk ? 1 : 0, at, day, pack ? 1 : 0,
      );
      if (!input.backfill) count(this.db, "scans", now);
      if (pack) {
        this.run(
          "INSERT INTO packs (id, user_id, variety_id, day, scanned_at) VALUES (?,?,?,?,?)",
          input.id, user, variety.id, day, at,
        );
      }
      if (input.barcode && /^\d{8}(\d{5})?$/.test(input.barcode) && !this.isListed(input.barcode)) {
        if (variety) this.vote(user, input.barcode, variety.id, input.ml, input.id, now);
        else {
          this.run(
            `INSERT INTO unknown_barcodes (barcode, chosen, ml) VALUES (?,?,?)
             ON CONFLICT DO UPDATE SET count = count + 1`,
            input.barcode, customName, input.ml,
          );
        }
      }
      return { pack };
    });
  }

  /** Falsche Sorte korrigieren: nur, solange das Pack noch zu ist. */
  changeVariety(user: string, packId: string, varietyId: string): void {
    const variety = this.variety(varietyId);
    this.transaction(() => {
      const pack = this.get("SELECT opened FROM packs WHERE id = ? AND user_id = ?", packId, user);
      if (!pack) throw new GameError(404, "Dieses Pack gibt es nicht.");
      if (pack.opened) throw new GameError(409, "Das Pack ist schon offen. Die Sorte steht jetzt fest.");
      this.run("UPDATE packs SET variety_id = ? WHERE id = ?", variety.id, packId);
      this.run("UPDATE entries SET variety_id = ? WHERE id = ? AND deleted = 0", variety.id, packId);
      this.run("UPDATE barcode_votes SET variety_id = ? WHERE scan_id = ? AND user_id = ?", variety.id, packId, user);
    });
  }

  /** Würfelt die Karte. Nochmaliges Öffnen liefert immer dieselbe Karte. */
  openPack(user: string, packId: string, now = Date.now()): Card {
    return this.transaction(() => {
      const pack = this.get("SELECT * FROM packs WHERE id = ? AND user_id = ?", packId, user);
      if (!pack) throw new GameError(404, "Dieses Pack gibt es nicht.");
      if (pack.opened) return toCard(this.get("SELECT * FROM cards WHERE id = ?", packId)!);

      const commons = this.get("SELECT commons_in_row FROM users WHERE id = ?", user)!
        .commons_in_row as number;
      const rarity = pickRarity(commons, this.roll());
      const number = this.get(
        "SELECT COALESCE(MAX(number), 0) + 1 AS next FROM cards WHERE variety_id = ? AND rarity = ?",
        pack.variety_id!, rarity,
      )!.next as number;
      this.run(
        "INSERT INTO cards (id, user_id, variety_id, rarity, number, date) VALUES (?,?,?,?,?,?)",
        packId, user, pack.variety_id!, rarity, number, pack.scanned_at!,
      );
      this.run("UPDATE packs SET opened = 1 WHERE id = ?", packId);
      count(this.db, "packs", now);
      this.run("UPDATE users SET commons_in_row = ? WHERE id = ?", nextCommonsInRow(commons, rarity), user);
      return toCard(this.get("SELECT * FROM cards WHERE id = ?", packId)!);
    });
  }

  fuse(user: string, input: FuseInput, now: number): Card {
    checkId(input.id);
    return this.transaction(() => {
      const done = this.get("SELECT * FROM cards WHERE id = ?", input.id);
      if (done) {
        if (done.user_id !== user || done.number !== null) throw new GameError(409, "Ungültige Anfrage.");
        return toCard(done);
      }
      const ids = Array.isArray(input.cardIds) ? [...new Set(input.cardIds)] : [];
      if (ids.length !== FUSE_COUNT || input.cardIds.length !== FUSE_COUNT) {
        throw new GameError(400, `Zum Verschmelzen brauchst du genau ${FUSE_COUNT} verschiedene Karten.`);
      }
      const cards = ids.map((id) => {
        const row = this.get("SELECT * FROM cards WHERE id = ? AND user_id = ? AND consumed = 0", String(id), user);
        if (!row) throw new GameError(409, "Eine der Karten ist nicht mehr da.");
        return toCard(row);
      });
      const first = cards[0]!;
      if (cards.some((c) => c.varietyId !== first.varietyId || c.rarity !== first.rarity)) {
        throw new GameError(400, "Alle Karten müssen dieselbe Sorte und Rarität haben.");
      }
      const rarity = fuseResult(first.rarity);
      if (!rarity) throw new GameError(400, `Karten ab ${RARITIES[3] === first.rarity ? "Episch" : "Legendär"} lassen sich nicht verschmelzen.`);
      for (const id of ids) {
        this.run("UPDATE cards SET consumed = 1 WHERE id = ?", id);
        this.run("DELETE FROM showcase WHERE card_id = ?", id);
      }
      this.run(
        "INSERT INTO cards (id, user_id, variety_id, rarity, number, date) VALUES (?,?,?,?,NULL,?)",
        input.id, user, first.varietyId, rarity, now,
      );
      return toCard(this.get("SELECT * FROM cards WHERE id = ?", input.id)!);
    });
  }

  /** Korrigiert einen Eintrag. Nach dem Öffnen des Packs steht die Sorte fest. */
  editEntry(user: string, id: string, input: EntryEdit): void {
    this.transaction(() => {
      const entry = this.get("SELECT * FROM entries WHERE id = ? AND user_id = ? AND deleted = 0", id, user);
      if (!entry) throw new GameError(404, "Diesen Eintrag gibt es nicht mehr.");
      const { variety, customName, mg } = this.checkCan(input);
      if (entry.got_pack && variety?.id !== entry.variety_id) {
        const pack = this.get("SELECT opened FROM packs WHERE id = ?", id);
        if (!variety || !pack || pack.opened) throw new GameError(409, "Das Pack ist schon offen. Die Sorte steht jetzt fest.");
        this.run("UPDATE packs SET variety_id = ? WHERE id = ?", variety.id, id);
        this.run("UPDATE barcode_votes SET variety_id = ? WHERE scan_id = ? AND user_id = ?", variety.id, id, user);
      }
      this.run(
        "UPDATE entries SET variety_id = ?, custom_name = ?, ml = ?, mg = ?, drunk = ? WHERE id = ?",
        variety?.id ?? null, customName, input.ml, mg, input.drunk ? 1 : 0, id,
      );
    });
  }

  /** Das Koffein verschwindet. Karte oder Pack bleiben, das Tageslimit wird nicht zurückgegeben. */
  deleteEntry(user: string, id: string): void {
    this.run(
      "UPDATE entries SET deleted = 1, mg = 0, ml = 0, variety_id = NULL, custom_name = NULL WHERE id = ? AND user_id = ?",
      id, user,
    );
  }

  /** Prüft Sorte oder eigenen Namen, Füllmenge und Koffein. Bekannte Sorten rechnet der Server selbst aus. */
  private checkCan(input: Pick<ScanInput, "varietyId" | "custom" | "ml">): { variety: Variety | null; customName: string | null; mg: number } {
    const variety = input.varietyId === null ? null : this.variety(input.varietyId);
    const customName = variety ? null : (input.custom?.name ?? "").trim();
    if (customName !== null && (customName === "" || customName.length > 60)) {
      throw new GameError(400, "Bitte einen Namen mit höchstens 60 Zeichen angeben.");
    }
    checkNumber(input.ml, 1, 3000, "Die Füllmenge");

    const mg = variety ? caffeineFor(variety.mg100, input.ml) : input.custom!.mg;
    checkNumber(mg, 0, 1000, "Das Koffein");
    return { variety, customName, mg };
  }

  /** Merkt sich, welche Sorte zu einem Barcode gehört. Eine neue Wahl ersetzt die eigene alte. */
  private vote(user: string, barcode: string, varietyId: string, ml: number, scanId: string, now: number): void {
    this.run(
      `INSERT INTO barcode_votes (barcode, user_id, variety_id, ml, scan_id, at) VALUES (?,?,?,?,?,?)
       ON CONFLICT DO UPDATE SET variety_id = excluded.variety_id, ml = excluded.ml, scan_id = excluded.scan_id`,
      barcode, user, varietyId, ml, scanId, now,
    );
  }

  /**
   * Sortenliste plus gelernte Barcodes. Die eigene Wahl zählt für einen selbst immer,
   * sonst gewinnt die häufigste, bei Gleichstand die älteste.
   */
  private withLearned(user: string): Variety[] {
    const votes = this.db
      .prepare(
        `SELECT barcode, variety_id, ml FROM barcode_votes GROUP BY barcode, variety_id, ml
         ORDER BY MAX(user_id = ?) DESC, COUNT(*) DESC, MIN(at), MIN(rowid)`,
      )
      .all(user) as Row[];
    const varieties = this.varieties().map((v) => ({ ...v, barcodes: [...v.barcodes] }));
    const done = new Set(varieties.flatMap((v) => v.barcodes.map((b) => b.code)));
    for (const { barcode, variety_id, ml } of votes) {
      const variety = varieties.find((v) => v.id === variety_id);
      if (!variety || done.has(barcode as string)) continue;
      done.add(barcode as string);
      variety.barcodes.push({ code: barcode as string, ml: ml as number });
    }
    return varieties;
  }

  private packsOn(user: string, day: string): number {
    return this.get("SELECT COUNT(*) AS n FROM packs WHERE user_id = ? AND day = ?", user, day)!.n as number;
  }

  private variety(id: string): Variety {
    const found = this.varieties().find((variety) => variety.id === id);
    if (!found) throw new GameError(400, "Diese Sorte gibt es nicht.");
    return found;
  }

  private isListed(barcode: string): boolean {
    return this.varieties().some((variety) => variety.barcodes.some((b) => b.code === barcode));
  }

  private get(sql: string, ...args: (string | number | null)[]): Row | undefined {
    return this.db.prepare(sql).get(...args) as Row | undefined;
  }

  private run(sql: string, ...args: (string | number | null)[]): void {
    this.db.prepare(sql).run(...args);
  }

  /** IMMEDIATE sperrt die Datenbank sofort, damit zwei Züge nie dieselbe Nummer sehen. */
  private transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}

export function checkId(id: unknown): void {
  if (typeof id !== "string" || !UUID.test(id)) throw new GameError(400, "Ungültige Kennung.");
}

function checkNumber(value: unknown, min: number, max: number, label: string): void {
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
    throw new GameError(400, `${label} muss zwischen ${min} und ${max} liegen.`);
  }
}
