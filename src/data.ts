/** Verbindung zum Server. Scans warten auf dem Gerät, bis der Server sie bestätigt hat. */
import { PACKS_PER_DAY, dayKey } from "../shared/rules";
import type { AvatarId } from "../shared/profile";
import type { Card, Circle, Entry, EntryEdit, FeedItem, Feedback, FriendAlbum, Invite, ScanInput, State } from "../shared/types";
import * as idb from "./idb";
import { forgetDrive, trashFolder } from "./drive";
import { copyPhoto, removeAllPhotos, removePhotos, setPhotoOwner, syncPhotos } from "./photos";
import { estimateMg } from "./varieties";

export class OfflineError extends Error {}
export class ServerError extends Error {}
/** Die Sitzung ist abgelaufen. Scans bleiben wie ohne Verbindung liegen, bis man wieder angemeldet ist. */
class SignedOutError extends OfflineError {}

export interface View extends State {
  offline: boolean;
  /** Packs aus Scans, die der Server noch nicht kennt. Sie lassen sich noch nicht öffnen. */
  waitingForServer: Set<string>;
}

interface Queued {
  /** Wem der Scan gehört, falls sich danach jemand anderes auf dem Gerät anmeldet. */
  user: string;
  input: ScanInput;
  expectsPack: boolean;
}

let state: State | null = null;
let queue: Queued[] = [];
let offline = false;
let signedOut = false;
let onChange: () => void = () => {};
let onNotice: (packsDenied: number) => void = () => {};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`./api/${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    offline = true;
    throw new OfflineError();
  }
  if (!response.headers.get("content-type")?.includes("json") || response.status >= 500) {
    offline = true;
    throw new OfflineError();
  }
  offline = false;
  signedOut = response.status === 401;
  if (signedOut) throw new SignedOutError();
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new ServerError(data.error);
  return data;
}

export async function start(change: () => void, notice: (packsDenied: number) => void): Promise<void> {
  onChange = change;
  onNotice = notice;
  try {
    state = (await idb.get<State>("kv", "state")) ?? null;
    queue = await idb.getAll<Queued>("queue");
  } catch {
    // Ohne Gerätespeicher (z. B. privater Modus) geht es nur mit Verbindung.
  }
  updatePhotoOwner();
  if (state) onChange(); // sofort den letzten Stand zeigen, der neue kommt gleich
  await refresh();
  window.addEventListener("online", () => void refresh());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refresh();
  });
}

let refreshing: Promise<void> | null = null;

/** Schickt wartende Scans und holt den neuen Stand. Läuft nie doppelt. */
export function refresh(): Promise<void> {
  refreshing ??= (async () => {
    try {
      // Erst fragen, wer angemeldet ist. Dann nur dessen wartende Scans schicken.
      state = await request<State>("GET", "state");
      if (await sendQueue()) state = await request<State>("GET", "state");
      await idb.put("kv", "state", state).catch(() => {});
    } catch (error) {
      if (error instanceof SignedOutError) await forgetState();
      if (!(error instanceof OfflineError) && !(error instanceof ServerError)) throw error;
    } finally {
      refreshing = null;
      updatePhotoOwner();
      onChange();
      if (!offline) void syncPhotos();
    }
  })();
  return refreshing;
}

/** Nur Fotos zu Karten und Packs, die der Server kennt, kommen ins Drive. */
function updatePhotoOwner(): void {
  if (!state) return setPhotoOwner(null, onChange);
  const { varieties, cards, packs } = state;
  const name = (varietyId: string, at: number) =>
    `${dayKey(at)} ${varieties.find((v) => v.id === varietyId)?.name ?? varietyId}.webp`;
  setPhotoOwner(
    {
      user: state.userId,
      drive: state.drive,
      names: new Map([
        ...cards.map((c) => [c.id, name(c.varietyId, c.date)] as const),
        ...packs.map((p) => [p.id, name(p.varietyId, p.scannedAt)] as const),
      ]),
    },
    onChange,
  );
}

const ownQueue = () => queue.filter((item) => item.user === state?.userId);

/** Der letzte Stand verschwindet vom Gerät. Fotos und wartende Scans bleiben liegen. */
async function forgetState(): Promise<void> {
  state = null;
  albums.clear();
  feed = null;
  updatePhotoOwner();
  await idb.remove("kv", "state").catch(() => {});
}

/** Liefert true, wenn etwas verschickt wurde. */
async function sendQueue(): Promise<boolean> {
  let denied = 0;
  const items = ownQueue();
  for (const item of items.sort((a, b) => a.input.scannedAt - b.input.scannedAt)) {
    let pack = false;
    try {
      pack = (await request<{ pack: boolean }>("POST", "scans", item.input)).pack;
    } catch (error) {
      // Lehnt der Server ab, hilft Wiederholen nicht. Ohne Verbindung bleibt der Scan liegen.
      if (error instanceof OfflineError) throw error;
    }
    queue = queue.filter((other) => other !== item);
    await idb.remove("queue", item.input.id).catch(() => {});
    if (item.expectsPack && !pack) {
      denied++;
      await removePhotos(item.input.id).catch(() => {});
    }
  }
  if (denied) onNotice(denied);
  return items.length > 0;
}

/** Speichert einen Scan. Ohne Verbindung wird geschätzt, ob es ein Pack gibt. */
export async function submitScan(input: ScanInput): Promise<{ pack: boolean }> {
  try {
    const result = await request<{ pack: boolean }>("POST", "scans", input);
    await refresh();
    return result;
  } catch (error) {
    if (!(error instanceof OfflineError)) throw error;
    const pack = !input.backfill && input.varietyId !== null && packsLeft() > 0;
    const item: Queued = { user: state!.userId, input, expectsPack: pack };
    await idb.put("queue", input.id, item);
    queue.push(item);
    onChange();
    return { pack };
  }
}

export async function openPack(id: string): Promise<Card> {
  if (queue.some((item) => item.input.id === id)) await refresh();
  if (queue.some((item) => item.input.id === id)) throw new OfflineError();
  const card = await request<Card>("POST", `packs/${id}/open`, {});
  await refresh();
  return card;
}

export async function changeVariety(packId: string, varietyId: string): Promise<void> {
  const waiting = queue.find((item) => item.input.id === packId);
  if (waiting) {
    waiting.input.varietyId = varietyId;
    await idb.put("queue", packId, waiting);
    onChange();
    return;
  }
  await request("POST", `packs/${packId}/variety`, { varietyId });
  await refresh();
}

export async function fuse(id: string, cardIds: string[], photoFrom: string): Promise<Card> {
  // Erst kopieren, dann verschmelzen: So geht das Foto auch bei einem Abbruch nicht verloren.
  await copyPhoto(photoFrom, id);
  let card: Card;
  try {
    card = await request<Card>("POST", "fuse", { id, cardIds });
  } catch (error) {
    if (error instanceof ServerError) await removePhotos(id).catch(() => {});
    throw error;
  }
  await removePhotos(...cardIds).catch(() => {});
  await refresh();
  return card;
}

export async function editEntry(id: string, edit: EntryEdit): Promise<void> {
  await request("POST", `entries/${id}`, edit);
  await refresh();
}

export async function deleteEntry(id: string): Promise<void> {
  await request("DELETE", `entries/${id}`);
  await refresh();
}

export async function askFriend(name: string): Promise<{ accepted: boolean }> {
  const result = await request<{ accepted: boolean }>("POST", "friends", { name });
  await refresh();
  return result;
}

export async function acceptFriend(id: string): Promise<void> {
  await request("POST", `friends/${id}/accept`, {});
  await refresh();
}

/** Lehnt eine Anfrage ab, zieht sie zurück oder beendet die Freundschaft. */
export async function removeFriend(id: string): Promise<void> {
  await request("DELETE", `friends/${id}`);
  albums.delete(id);
  await refresh();
}

export const readInvite = (code: string): Promise<Invite> => request<Invite>("GET", `invites/${encodeURIComponent(code)}`);

export async function acceptInvite(code: string): Promise<void> {
  await request("POST", `invites/${encodeURIComponent(code)}`, {});
  await refresh();
}

/** Alben der Freunde, solange die App offen ist. Auf dem Gerät werden sie nicht gespeichert. */
const albums = new Map<string, FriendAlbum>();
export const knownAlbum = (id: string): FriendAlbum | undefined => albums.get(id);
export async function friendAlbum(id: string): Promise<FriendAlbum> {
  const album = await request<FriendAlbum>("GET", `friends/${id}`);
  albums.set(id, album);
  return album;
}

export async function saveShowcase(cardIds: string[]): Promise<void> {
  await request("POST", "showcase", { cardIds });
  await refresh();
}

let feed: FeedItem[] | null = null;
export const knownFeed = (): FeedItem[] | null => feed;
export async function loadFeed(): Promise<FeedItem[]> {
  feed = await request<FeedItem[]>("GET", "feed");
  return feed;
}

/** Das Gerät liest der Server aus der Anfrage. */
export const sendFeedback = (id: string, text: string): Promise<void> => request("POST", "feedback", { id, text });
export const loadFeedback = (): Promise<Feedback[]> => request("GET", "feedback");
export async function finishFeedback(id: string): Promise<void> {
  await request("POST", `feedback/${id}/done`, {});
  await refresh();
}

export async function saveProfile(name: string, avatar: AvatarId): Promise<void> {
  await request("POST", "profile", { name, avatar });
  await refresh();
}

export async function logout(): Promise<void> {
  await request("POST", "logout", {});
  signedOut = true;
  await forgetState();
  onChange();
}

export async function disconnectDrive(): Promise<void> {
  await request("POST", "drive/disconnect", {});
  forgetDrive();
  await refresh();
}

/** Löscht das Konto auf dem Server und alles, was auf diesem Gerät liegt. Der Drive-Ordner nur auf Wunsch. */
export async function deleteAccount(withDrive: boolean): Promise<void> {
  if (withDrive) await trashFolder();
  await request("DELETE", "account");
  signedOut = true;
  queue = [];
  await forgetState();
  await Promise.all([idb.clear("queue"), removeAllPhotos()]).catch(() => {});
  onChange();
}

export const isSignedOut = (): boolean => signedOut;
export const waitingScans = (): number => ownQueue().length;

export function packsLeft(): number {
  const today = dayKey(Date.now());
  const known = state && state.today === today ? state.packsToday : 0;
  const waiting = ownQueue().filter((q) => q.expectsPack && dayKey(q.input.scannedAt) === today).length;
  return Math.max(0, PACKS_PER_DAY - known - waiting);
}

/** Ein auf dem Gerät gemerkter Stand von früher kennt noch keine Freunde. */
const NO_CIRCLE: Circle = { invite: "", friends: [], incoming: [], outgoing: [] };

/** Der Stand, wie ihn die Bildschirme zeigen: Server plus wartende Scans. */
export function view(): View | null {
  if (!state) return null;
  const { varieties } = state;
  const own = ownQueue();
  const entries: Entry[] = own.map(({ input, expectsPack }) => ({
    id: input.id,
    varietyId: input.varietyId,
    customName: input.custom?.name ?? null,
    ml: input.ml,
    mg: input.custom?.mg ?? estimateMg(varieties, input),
    drunk: input.drunk,
    at: input.scannedAt,
    day: dayKey(input.scannedAt),
    pack: expectsPack,
  }));
  const packs = own
    .filter((item) => item.expectsPack)
    .map(({ input }) => ({ id: input.id, varietyId: input.varietyId!, scannedAt: input.scannedAt }));
  return {
    ...state,
    circle: state.circle ?? NO_CIRCLE,
    showcase: state.showcase ?? [],
    inbox: state.inbox ?? null,
    today: dayKey(Date.now()),
    offline,
    entries: [...entries, ...state.entries].sort((a, b) => b.at - a.at),
    packs: [...state.packs, ...packs],
    waitingForServer: new Set(own.map((item) => item.input.id)),
  };
}
