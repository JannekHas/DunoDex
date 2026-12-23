import { DatabaseSync } from "node:sqlite";
import { dayKey } from "../shared/rules.ts";

export function openDatabase(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      commons_in_row INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      variety_id TEXT,
      custom_name TEXT,
      ml INTEGER NOT NULL,
      mg INTEGER NOT NULL,
      drunk INTEGER NOT NULL,
      at INTEGER NOT NULL,
      day TEXT NOT NULL,
      got_pack INTEGER NOT NULL,
      deleted INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS entries_user ON entries(user_id);
    CREATE TABLE IF NOT EXISTS packs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      variety_id TEXT NOT NULL,
      day TEXT NOT NULL,
      scanned_at INTEGER NOT NULL,
      opened INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS packs_user_day ON packs(user_id, day);
    CREATE TABLE IF NOT EXISTS cards (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      variety_id TEXT NOT NULL,
      rarity TEXT NOT NULL,
      number INTEGER,
      date INTEGER NOT NULL,
      consumed INTEGER NOT NULL DEFAULT 0,
      UNIQUE (variety_id, rarity, number)
    );
    CREATE INDEX IF NOT EXISTS cards_user ON cards(user_id);
    -- Von Nutzern gelernte Barcodes: eine Stimme je Nutzer und Barcode.
    CREATE TABLE IF NOT EXISTS barcode_votes (
      barcode TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id),
      variety_id TEXT NOT NULL,
      ml INTEGER NOT NULL,
      scan_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (barcode, user_id)
    );
    -- Barcodes von Dosen, deren Sorte in der Liste ganz fehlt.
    CREATE TABLE IF NOT EXISTS unknown_barcodes (
      barcode TEXT NOT NULL,
      chosen TEXT NOT NULL,
      ml INTEGER NOT NULL,
      count INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (barcode, chosen, ml)
    );
  `);
  addProfiles(db);
  return db;
}

/** Zählt anonym mit, wie viel an einem Tag los war. Die Zahlen bleiben, auch wenn Konten gelöscht werden. */
export function count(db: DatabaseSync, what: "active" | "joined" | "gone" | "scans" | "packs", now: number): void {
  db.prepare(`INSERT INTO days (day, ${what}) VALUES (?, 1) ON CONFLICT DO UPDATE SET ${what} = ${what} + 1`).run(dayKey(now));
}

/** Ältere Datenbanken kennen noch keine Google-Konten und Profile. */
function addProfiles(db: DatabaseSync): void {
  const known = (db.prepare("PRAGMA table_info(users)").all() as { name: string }[]).map((column) => column.name);
  for (const column of ["google_id", "name_key", "avatar", "drive_token", "invite"]) {
    if (!known.includes(column)) db.exec(`ALTER TABLE users ADD COLUMN ${column} TEXT`);
  }
  // joined und seen sind der erste und der letzte Tag, an dem jemand da war.
  for (const column of ["joined TEXT", "seen TEXT", "admin INTEGER"]) {
    if (!known.includes(column.split(" ")[0]!)) db.exec(`ALTER TABLE users ADD COLUMN ${column}`);
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_google ON users(google_id);
    -- name_key ist der Name in Kleinbuchstaben, damit "Toni" und "toni" nicht beide gehen.
    CREATE UNIQUE INDEX IF NOT EXISTS users_name ON users(name_key);
    CREATE UNIQUE INDEX IF NOT EXISTS users_invite ON users(invite);
    -- Eine Zeile je Paar. from_id hat gefragt, to_id muss annehmen.
    CREATE TABLE IF NOT EXISTS friendships (
      from_id TEXT NOT NULL REFERENCES users(id),
      to_id TEXT NOT NULL REFERENCES users(id),
      accepted INTEGER NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (from_id, to_id)
    );
    CREATE TABLE IF NOT EXISTS days (
      day TEXT PRIMARY KEY,
      active INTEGER NOT NULL DEFAULT 0,
      joined INTEGER NOT NULL DEFAULT 0,
      gone INTEGER NOT NULL DEFAULT 0,
      scans INTEGER NOT NULL DEFAULT 0,
      packs INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      text TEXT NOT NULL,
      device TEXT NOT NULL,
      at INTEGER NOT NULL,
      done INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS showcase (
      card_id TEXT PRIMARY KEY REFERENCES cards(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      slot INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS friendships_to ON friendships(to_id);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      used_at INTEGER NOT NULL
    );
  `);
}
