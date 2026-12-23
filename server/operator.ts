/** Was der Betreiber wissen darf: anonyme Tageszahlen und die Rückmeldungen, die Nutzer bewusst abschicken. */
import type { DatabaseSync } from "node:sqlite";
import type { AvatarId } from "../shared/profile.ts";
import { dayKey } from "../shared/rules.ts";
import { FEEDBACK_MAX, type Feedback } from "../shared/types.ts";
import { count } from "./db.ts";
import { GameError, checkId } from "./game.ts";

const FEEDBACK_PER_DAY = 20;

export class Operator {
  private readonly db: DatabaseSync;
  constructor(db: DatabaseSync) {
    this.db = db;
  }

  /**
   * Zählt jeden Nutzer höchstens einmal am Tag. Am Nutzer stehen nur sein erster und sein letzter Tag,
   * an welchen Tagen er dazwischen da war, wird nicht gespeichert.
   */
  visit(user: string, now: number): void {
    const today = dayKey(now);
    const known = this.db.prepare("SELECT joined, seen FROM users WHERE id = ?").get(user);
    if (!known || known.seen === today) return;
    this.db.prepare("UPDATE users SET joined = COALESCE(joined, ?), seen = ? WHERE id = ?").run(today, today, user);
    if (!known.joined) count(this.db, "joined", now);
    count(this.db, "active", now);
  }

  /** Offene Rückmeldungen. Null für alle außer dem Betreiber. */
  inbox(user: string): number | null {
    if (!this.isAdmin(user)) return null;
    return this.db.prepare("SELECT COUNT(*) AS n FROM feedback WHERE done = 0").get()!.n as number;
  }

  send(user: string, input: { id: string; text: string }, device: string, now: number): void {
    checkId(input.id);
    const text = String(input.text ?? "").trim();
    if (!text || text.length > FEEDBACK_MAX) throw new GameError(400, `Bitte schreib 1 bis ${FEEDBACK_MAX} Zeichen.`);
    const sent = this.db.prepare("SELECT COUNT(*) AS n FROM feedback WHERE user_id = ? AND at > ?").get(user, now - 86_400_000)!;
    if ((sent.n as number) >= FEEDBACK_PER_DAY) throw new GameError(429, "Das war heute schon viel Feedback. Mach bitte morgen weiter.");
    // Kommt dieselbe Nachricht nach einem Verbindungsabbruch nochmal, zählt sie nur einmal.
    this.db
      .prepare("INSERT INTO feedback (id, user_id, text, device, at) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING")
      .run(input.id, user, text, device.slice(0, 300), now);
  }

  list(user: string): Feedback[] {
    this.checkAdmin(user);
    return this.db
      .prepare(
        `SELECT f.*, u.name, u.avatar FROM feedback f JOIN users u ON u.id = f.user_id
         ORDER BY f.done, f.at DESC, f.rowid DESC LIMIT 200`,
      )
      .all()
      .map((row) => ({
        id: row.id as string,
        name: row.name as string,
        avatar: row.avatar as AvatarId | null,
        text: row.text as string,
        device: row.device as string,
        at: row.at as number,
        done: row.done === 1,
      }));
  }

  finish(user: string, id: string): void {
    this.checkAdmin(user);
    this.db.prepare("UPDATE feedback SET done = 1 WHERE id = ?").run(id);
  }

  private isAdmin(user: string): boolean {
    return this.db.prepare("SELECT admin FROM users WHERE id = ?").get(user)?.admin === 1;
  }

  /** Andere erfahren nicht einmal, dass es das gibt. */
  private checkAdmin(user: string): void {
    if (!this.isAdmin(user)) throw new GameError(404, "Das gibt es hier nicht.");
  }
}
