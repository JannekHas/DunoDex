/**
 * Anmeldung über Google per Weiterleitung, danach eine eigene Sitzung im Cookie.
 * Abgefragt wird nur "openid": DunoDex bekommt eine Kennung, aber weder E-Mail noch Namen.
 *
 * Der Zugriff auf Google Drive ist eine zweite, freiwillige Erlaubnis. Der Server bewahrt dafür
 * nur den verschlüsselten Dauerschlüssel auf und gibt der App kurzlebige. Fotos laufen nie über ihn.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";

const DAY = 86_400_000;
/** So lange bleibt man ohne Besuch angemeldet. */
const SESSION_DAYS = 180;
const SESSION = "__Host-dunodex";
const LOGIN = "__Host-dunodex-login";

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  /** Adresse der App ohne Schrägstrich am Ende. */
  origin: string;
  /** 32 Byte in base64url. Verschlüsselt die Drive-Schlüssel in der Datenbank. */
  driveKey: string;
}

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
type Purpose = "login" | "drive";
interface Tokens {
  id_token?: string;
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
}

const secret = () => randomBytes(32).toString("base64url");
const sha256 = (text: string) => createHash("sha256").update(text).digest("base64url");
const cookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

function readCookie(req: IncomingMessage, name: string): string | null {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [key, value] = part.trim().split("=");
    if (key === name && value) return value;
  }
  return null;
}

export class Auth {
  private readonly db: DatabaseSync;
  private readonly config: GoogleConfig;
  private readonly request: typeof fetch;
  constructor(db: DatabaseSync, config: GoogleConfig, request: typeof fetch = fetch) {
    this.db = db;
    this.config = config;
    this.request = request;
  }

  currentUser(req: IncomingMessage, now = Date.now()): string | null {
    const token = readCookie(req, SESSION);
    if (!token) return null;
    const row = this.db.prepare("SELECT user_id, used_at FROM sessions WHERE token_hash = ?").get(sha256(token)) as
      | { user_id: string; used_at: number }
      | undefined;
    if (!row || row.used_at < now - SESSION_DAYS * DAY) return null;
    if (row.used_at < now - DAY) {
      this.db.prepare("UPDATE sessions SET used_at = ? WHERE token_hash = ?").run(now, sha256(token));
    }
    return row.user_id;
  }

  /** Bearbeitet die Wege rund um die Anmeldung. Liefert false, wenn die Anfrage woanders hingehört. */
  async handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? "/", "http://x");
    const route = `${req.method} ${url.pathname}`;
    if (route === "GET /login") this.begin(res, "login");
    else if (route === "GET /drive/connect") this.connectDrive(req, res);
    else if (route === "POST /drive/token") await this.sendDriveToken(req, res);
    else if (route === "POST /drive/disconnect") {
      await this.disconnectDrive(this.currentUser(req));
      sendJson(res, 200, {});
    } else if (route === "DELETE /account") {
      // Erst Google den Zugriff entziehen, danach löscht das Spiel das Konto.
      await this.disconnectDrive(this.currentUser(req));
      return false;
    }
    else if (route === "GET /login/google") await this.finish(req, res, url.searchParams);
    else if (route === "POST /logout") this.logout(req, res);
    else return false;
    return true;
  }

  private get redirectUri(): string {
    return `${this.config.origin}/api/login/google`;
  }

  private begin(res: ServerResponse, purpose: Purpose, extra: Record<string, string> = {}): void {
    const [state, nonce, verifier] = [secret(), secret(), secret()];
    const query = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.redirectUri,
      response_type: "code",
      scope: "openid",
      state,
      nonce,
      code_challenge: sha256(verifier),
      code_challenge_method: "S256",
      prompt: "select_account",
      ...extra,
    });
    redirect(res, `https://accounts.google.com/o/oauth2/v2/auth?${query}`, [
      cookie(LOGIN, [state, nonce, verifier, purpose].join("."), 600),
    ]);
  }

  private async finish(req: IncomingMessage, res: ServerResponse, query: URLSearchParams): Promise<void> {
    const [state, nonce, verifier, purpose] = (readCookie(req, LOGIN) ?? "").split(".");
    const clear = cookie(LOGIN, "", 0);
    const code = query.get("code");
    if (!state || !nonce || !verifier || query.get("state") !== state || !code) {
      return redirect(res, `${this.config.origin}/#/${purpose === "drive" ? "drive" : "anmeldung"}-fehler`, [clear]);
    }
    try {
      const tokens = await this.exchange({ grant_type: "authorization_code", code, redirect_uri: this.redirectUri, code_verifier: verifier });
      const googleId = this.googleId(tokens, nonce);
      if (purpose === "drive") {
        this.saveDrive(this.currentUser(req), googleId, tokens);
        return redirect(res, `${this.config.origin}/#/drive-verbunden`, [clear]);
      }
      const token = this.openSession(googleId, Date.now());
      redirect(res, `${this.config.origin}/#/home`, [clear, cookie(SESSION, token, 400 * 86_400)]);
    } catch (error) {
      console.error("Anmeldung fehlgeschlagen:", error instanceof Error ? error.message : "unbekannt");
      redirect(res, `${this.config.origin}/#/${purpose === "drive" ? "drive" : "anmeldung"}-fehler`, [clear]);
    }
  }

  private async exchange(input: Record<string, string>): Promise<Tokens> {
    const response = await this.request("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({ client_id: this.config.clientId, client_secret: this.config.clientSecret, ...input }),
      signal: AbortSignal.timeout(10_000),
    });
    const tokens = (await response.json()) as Tokens;
    if (!response.ok) throw new GoogleError(tokens.error ?? String(response.status));
    return tokens;
  }

  /**
   * Liest die Google-Kennung aus dem Token. Es kommt direkt per HTTPS von Google,
   * deshalb reicht es laut OpenID Connect, seinen Inhalt zu prüfen.
   */
  private googleId(tokens: Tokens, nonce: string): string {
    const claims = JSON.parse(Buffer.from((tokens.id_token ?? "").split(".")[1] ?? "", "base64url").toString() || "{}") as Record<string, unknown>;
    const valid =
      (claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com") &&
      claims.aud === this.config.clientId &&
      claims.nonce === nonce &&
      typeof claims.exp === "number" && claims.exp * 1000 > Date.now() &&
      typeof claims.sub === "string" && claims.sub !== "";
    if (!valid) throw new Error("Das Token von Google passt nicht.");
    return claims.sub as string;
  }

  private connectDrive(req: IncomingMessage, res: ServerResponse): void {
    const user = this.currentUser(req);
    if (!user) return redirect(res, `${this.config.origin}/#/home`, []);
    const { google_id } = this.db.prepare("SELECT google_id FROM users WHERE id = ?").get(user) as { google_id: string };
    this.begin(res, "drive", { scope: `openid ${DRIVE_SCOPE}`, access_type: "offline", prompt: "consent", login_hint: google_id });
  }

  private saveDrive(user: string | null, googleId: string, tokens: Tokens): void {
    if (!tokens.scope?.split(" ").includes(DRIVE_SCOPE) || !tokens.refresh_token) throw new Error("Drive wurde nicht erlaubt.");
    // Fotos gehören in das Drive des Kontos, mit dem man angemeldet ist.
    const done = this.db
      .prepare("UPDATE users SET drive_token = ? WHERE id = ? AND google_id = ?")
      .run(this.encrypt(tokens.refresh_token), user, googleId);
    if (!done.changes) throw new Error("Drive gehört zu einem anderen Google-Konto.");
  }

  private driveToken(user: string | null): string | null {
    const row = this.db.prepare("SELECT drive_token FROM users WHERE id = ?").get(user) as { drive_token: string | null } | undefined;
    return row?.drive_token ? this.decrypt(row.drive_token) : null;
  }

  /** Gibt der App einen Schlüssel für etwa eine Stunde. Damit spricht sie selbst mit Google Drive. */
  private async sendDriveToken(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const user = this.currentUser(req);
    if (!user) return sendJson(res, 401, { error: "Bitte melde dich an." });
    const refresh = this.driveToken(user);
    if (!refresh) return sendJson(res, 200, { token: null });
    try {
      const { access_token, expires_in } = await this.exchange({ grant_type: "refresh_token", refresh_token: refresh });
      sendJson(res, 200, { token: access_token, seconds: expires_in });
    } catch (error) {
      if (!(error instanceof GoogleError) || error.message !== "invalid_grant") {
        return sendJson(res, 502, { error: "Google Drive antwortet gerade nicht." });
      }
      // Der Nutzer hat den Zugriff bei Google entzogen, oder er ist abgelaufen.
      this.db.prepare("UPDATE users SET drive_token = NULL WHERE id = ?").run(user);
      sendJson(res, 200, { token: null });
    }
  }

  private async disconnectDrive(user: string | null): Promise<void> {
    const token = this.driveToken(user);
    if (!token) return;
    this.db.prepare("UPDATE users SET drive_token = NULL WHERE id = ?").run(user);
    await this.request("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(5_000),
    }).catch(() => console.error("Google hat das Trennen von Drive nicht bestätigt."));
  }

  private encrypt(text: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", Buffer.from(this.config.driveKey, "base64url"), iv);
    const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
  }

  private decrypt(text: string): string {
    const all = Buffer.from(text, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", Buffer.from(this.config.driveKey, "base64url"), all.subarray(0, 12));
    decipher.setAuthTag(all.subarray(12, 28));
    return decipher.update(all.subarray(28), undefined, "utf8") + decipher.final("utf8");
  }

  private openSession(googleId: string, now: number): string {
    this.db.prepare("DELETE FROM sessions WHERE used_at < ?").run(now - SESSION_DAYS * DAY);
    this.db.prepare("INSERT INTO users (id, google_id, name) VALUES (?, ?, '') ON CONFLICT DO NOTHING").run(randomUUID(), googleId);
    const user = this.db.prepare("SELECT id FROM users WHERE google_id = ?").get(googleId) as { id: string };
    const token = secret();
    this.db.prepare("INSERT INTO sessions (token_hash, user_id, used_at) VALUES (?, ?, ?)").run(sha256(token), user.id, now);
    return token;
  }

  private logout(req: IncomingMessage, res: ServerResponse): void {
    const token = readCookie(req, SESSION);
    if (token) this.db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
    res.setHeader("set-cookie", cookie(SESSION, "", 0));
    sendJson(res, 200, {});
  }
}

class GoogleError extends Error {}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

function redirect(res: ServerResponse, location: string, cookies: string[]): void {
  res.writeHead(302, { location, "cache-control": "no-store", "set-cookie": cookies });
  res.end();
}
