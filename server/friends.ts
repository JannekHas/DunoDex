/** Freunde: Einladungslink, Suche nach dem Namen, Anfragen und das Album der anderen. */
import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { type AvatarId, cleanName } from "../shared/profile.ts";
import { type Rarity, dayKey } from "../shared/rules.ts";
import type { Card, Circle, FeedItem, FriendAlbum, Invite, Owned, Person } from "../shared/types.ts";
import { GameError } from "./game.ts";

type Row = Record<string, string | number | null>;
const toPerson = (row: Row): Person => ({
  id: row.id as string,
  name: row.name as string,
  avatar: row.avatar as AvatarId,
});

const FEED_SIZE = 30;

/** Karte, wie andere sie sehen: ohne Kennung, denn darunter liegt das Foto, und mit dem Tag statt der Uhrzeit. */
const shown = (row: Row): Card => ({
  id: "",
  varietyId: row.variety_id as string,
  rarity: row.rarity as Rarity,
  number: row.number as number | null,
  date: Date.parse(`${dayKey(row.date as number)}T12:00:00Z`),
});

export class Friends {
  private readonly db: DatabaseSync;
  constructor(db: DatabaseSync) {
    this.db = db;
  }

  /** Freunde, offene Anfragen und der eigene Einladungscode. */
  circle(user: string): Circle {
    const people = (sql: string, ...args: string[]) => this.all(`SELECT u.id, u.name, u.avatar ${sql}`, ...args);
    return {
      invite: this.inviteOf(user),
      friends: people(
        `, (SELECT COUNT(DISTINCT variety_id) FROM cards WHERE user_id = u.id) AS varieties
         FROM friendships f JOIN users u ON u.id = CASE f.from_id WHEN ? THEN f.to_id ELSE f.from_id END
         WHERE f.accepted = 1 AND ? IN (f.from_id, f.to_id) ORDER BY u.name_key`,
        user, user,
      ).map((row) => ({ ...toPerson(row), varieties: row.varieties as number })),
      incoming: people(
        "FROM friendships f JOIN users u ON u.id = f.from_id WHERE f.to_id = ? AND f.accepted = 0 ORDER BY f.at", user,
      ).map(toPerson),
      outgoing: people(
        "FROM friendships f JOIN users u ON u.id = f.to_id WHERE f.from_id = ? AND f.accepted = 0 ORDER BY f.at", user,
      ).map(toPerson),
    };
  }

  /** Anfrage über den genauen Namen. Hat der andere schon gefragt, sind beide sofort befreundet. */
  ask(user: string, name: unknown, now: number): { accepted: boolean } {
    const key = cleanName(String(name)).toLowerCase();
    const other = this.get("SELECT id FROM users WHERE name_key = ?", key)?.id as string | undefined;
    if (!other) throw new GameError(404, "Diesen Namen gibt es nicht. Prüf die Schreibweise.");
    if (other === user) throw new GameError(400, "Das bist du selbst.");
    const known = this.between(user, other);
    if (known?.accepted) throw new GameError(409, "Ihr seid schon befreundet.");
    if (known?.from_id === other) this.connect(user, other, now);
    else if (!known) this.run("INSERT INTO friendships (from_id, to_id, accepted, at) VALUES (?,?,0,?)", user, other, now);
    return { accepted: known?.from_id === other };
  }

  /** Annehmen kann nur, wer gefragt wurde. */
  accept(user: string, other: string, now: number): void {
    const known = this.between(user, other);
    if (!known || (known.from_id === user && !known.accepted)) throw new GameError(404, "Diese Anfrage gibt es nicht mehr.");
    this.connect(user, other, now);
  }

  /**
   * Ablehnen, zurückziehen oder Freundschaft beenden. Danach gilt ein neuer Einladungslink,
   * sonst käme der andere mit dem alten einfach wieder herein.
   */
  remove(user: string, other: string): void {
    const known = this.between(user, other);
    if (!known) return;
    this.run("DELETE FROM friendships WHERE from_id = ? AND to_id = ?", known.from_id!, known.to_id!);
    if (known.accepted) this.run("UPDATE users SET invite = NULL WHERE id = ?", user);
  }

  /** Zeigt, von wem ein Einladungslink kommt. */
  invite(user: string, code: string): Invite {
    const row = this.get("SELECT id, name, avatar FROM users WHERE invite = ? AND name_key IS NOT NULL", code);
    if (!row) throw new GameError(404, "Diese Einladung gilt nicht mehr. Lass dir einen neuen Link schicken.");
    const known = this.between(user, row.id as string);
    return { ...toPerson(row), relation: row.id === user ? "self" : known?.accepted ? "friend" : "none" };
  }

  acceptInvite(user: string, code: string, now: number): Person {
    const { relation, ...person } = this.invite(user, code);
    if (relation === "self") throw new GameError(400, "Das ist dein eigener Link. Schick ihn an einen Freund.");
    if (relation === "none") this.connect(user, person.id, now);
    return person;
  }

  /** Die letzten gezogenen Karten von einem selbst und den Freunden. */
  feed(user: string): FeedItem[] {
    return this.all(
      `SELECT c.*, u.id AS person, u.name, u.avatar FROM cards c JOIN users u ON u.id = c.user_id
       WHERE c.number IS NOT NULL AND (u.id = ? OR u.id IN (
         SELECT CASE from_id WHEN ? THEN to_id ELSE from_id END FROM friendships WHERE accepted = 1 AND ? IN (from_id, to_id)))
       ORDER BY c.rowid DESC LIMIT ${FEED_SIZE}`,
      user, user, user,
    ).map((row) => ({
      person: toPerson({ ...row, id: row.person! }),
      card: { ...shown(row), id: row.person === user ? (row.id as string) : "" },
    }));
  }

  /** Zahlen je Sorte und Rarität, dazu die Vitrine. Kein Koffein, keine Fotos, keine Uhrzeiten. */
  album(user: string, friend: string): FriendAlbum {
    if (!this.between(user, friend)?.accepted) throw new GameError(404, "Ihr seid nicht befreundet.");
    const owned = this.all(
      `SELECT variety_id, rarity, SUM(consumed = 0) AS count, MIN(CASE consumed WHEN 0 THEN number END) AS best
       FROM cards WHERE user_id = ? GROUP BY variety_id, rarity`,
      friend,
    ).map((row): Owned => ({
      varietyId: row.variety_id as string,
      rarity: row.rarity as Rarity,
      count: row.count as number,
      best: row.best as number | null,
    }));
    const showcase = this.all(
      "SELECT c.* FROM showcase s JOIN cards c ON c.id = s.card_id WHERE s.user_id = ? ORDER BY s.slot", friend,
    ).map(shown);
    return { ...toPerson(this.get("SELECT id, name, avatar FROM users WHERE id = ?", friend)!), owned, showcase };
  }

  private inviteOf(user: string): string {
    const known = this.get("SELECT invite FROM users WHERE id = ?", user)?.invite;
    if (known) return known as string;
    const code = randomBytes(16).toString("base64url");
    this.run("UPDATE users SET invite = ? WHERE id = ?", code, user);
    return code;
  }

  private between(a: string, b: string): Row | undefined {
    return this.get(
      "SELECT * FROM friendships WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)", a, b, b, a,
    );
  }

  private connect(user: string, other: string, now: number): void {
    const known = this.between(user, other);
    if (known) this.run("UPDATE friendships SET accepted = 1 WHERE from_id = ? AND to_id = ?", known.from_id!, known.to_id!);
    else this.run("INSERT INTO friendships (from_id, to_id, accepted, at) VALUES (?,?,1,?)", other, user, now);
  }

  private all(sql: string, ...args: (string | number)[]): Row[] {
    return this.db.prepare(sql).all(...args) as Row[];
  }

  private get(sql: string, ...args: (string | number)[]): Row | undefined {
    return this.db.prepare(sql).get(...args) as Row | undefined;
  }

  private run(sql: string, ...args: (string | number)[]): void {
    this.db.prepare(sql).run(...args);
  }
}
