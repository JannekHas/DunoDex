/**
 * Fotos liegen unter der Kennung ihrer Karte auf dem Gerät und, wenn erlaubt, im Google Drive des Nutzers.
 * Hochgeladen wird im Hintergrund. Was nicht klappt, wird beim nächsten Abgleich nachgeholt.
 */
import {
  type DrivePhoto, downloadPhoto, forgetDrive, listPhotos, replacePhoto, trashPhoto, uploadPhoto,
} from "./drive";
import * as idb from "./idb";

/** Ein Foto ohne Vermerk ist noch nicht in Drive. "remove" merkt sich, in wessen Drive es weg soll. */
type Note = { version: string } | { remove: string };

export interface PhotoOwner {
  user: string;
  drive: boolean;
  /** Eigene Karten und Packs, dazu der Dateiname fürs Drive. */
  names: Map<string, string>;
}

const LIST_AGAIN_MS = 60_000;
const urls = new Map<string, string>();
/** Während eines Uploads geänderte Fotos müssen danach nochmal hoch. */
const changed = new Set<string>();
const loading = new Map<string, Promise<Blob | null>>();
let owner: PhotoOwner | null = null;
let list: { at: number; files: Promise<Map<string, DrivePhoto>> } | null = null;
let revision = 0;
let onChange: () => void = () => {};

/** Zählt hoch, wenn auf einem anderen Gerät Fotos dazugekommen oder ersetzt worden sind. */
export const photoRevision = (): number => revision;

/** Sagt, wessen Fotos gerade gezeigt werden. Ohne Anmeldung null. */
export function setPhotoOwner(next: PhotoOwner | null, change: () => void): void {
  if (next?.user !== owner?.user || next?.drive !== owner?.drive) {
    forgetDrive();
    list = null;
  }
  owner = next;
  onChange = change;
}

export async function photoUrl(cardId: string): Promise<string | null> {
  const known = urls.get(cardId);
  if (known) return known;
  const blob = await photoBlob(cardId).catch(() => null);
  if (!blob) return null;
  const again = urls.get(cardId);
  if (again) return again;
  const url = URL.createObjectURL(blob);
  urls.set(cardId, url);
  return url;
}

/** Welche Karten ein Foto haben. Meldet erst die vom Gerät, dann zusätzlich die aus Drive. */
export async function findPhotos(found: (ids: Set<string>) => void): Promise<void> {
  const ids = new Set(await idb.keys("photos").catch(() => []));
  found(ids);
  if (!owner?.drive) return;
  const files = await driveFiles().catch(() => null);
  if (files) found(new Set([...ids, ...files.keys()]));
}

/** Holt das Foto vom Gerät, sonst aus Drive. Wirft, wenn Drive gerade nicht erreichbar ist. */
async function photoBlob(cardId: string): Promise<Blob | null> {
  const local = await idb.get<Blob>("photos", cardId).catch(() => undefined);
  if (local) return local;
  if (!owner?.drive || !owner.names.has(cardId)) return null;
  let work = loading.get(cardId);
  if (!work) {
    work = inTurn(() => fetchPhoto(cardId)).finally(() => loading.delete(cardId));
    loading.set(cardId, work);
  }
  return work;
}

async function fetchPhoto(cardId: string): Promise<Blob | null> {
  const file = (await driveFiles()).get(cardId);
  if (!file) return null;
  const blob = await downloadPhoto(file);
  if (!changed.has(cardId)) {
    await idb.put("photos", cardId, blob).catch(() => {});
    await idb.put("sync", cardId, { version: file.version } satisfies Note).catch(() => {});
  }
  return blob;
}

/** Höchstens vier Downloads gleichzeitig, auch wenn ein volles Album aufgeht. */
let free = 4;
const waiting: (() => void)[] = [];
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (free > 0) free--;
  else await new Promise<void>((go) => waiting.push(go));
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else free++;
  }
}

function driveFiles(): Promise<Map<string, DrivePhoto>> {
  if (list && Date.now() - list.at < LIST_AGAIN_MS) return list.files;
  const before = list?.files;
  const current = { at: Date.now(), files: listPhotos() };
  list = current;
  current.files.then(
    async (files) => {
      const old = await before?.catch(() => null);
      if (old && [...files.keys()].some((card) => !old.has(card))) announce();
    },
    () => {
      if (list === current) list = null;
    },
  );
  return current.files;
}

function announce(): void {
  revision++;
  onChange();
}

export async function savePhoto(cardId: string, photo: Blob): Promise<void> {
  changed.add(cardId);
  await idb.put("photos", cardId, photo);
  await idb.remove("sync", cardId);
  forget(cardId);
  void syncPhotos();
}

/** Beim Verschmelzen übernimmt die neue Karte das gewählte Foto. */
export async function copyPhoto(from: string, to: string): Promise<void> {
  const blob = await photoBlob(from);
  if (blob) await savePhoto(to, blob);
}

export async function removePhotos(...cardIds: string[]): Promise<void> {
  await idb.remove("photos", ...cardIds);
  for (const id of cardIds) {
    forget(id);
    if (owner) await idb.put("sync", id, { remove: owner.user } satisfies Note);
  }
}

/** Nur beim Löschen des Kontos. */
export async function removeAllPhotos(): Promise<void> {
  await idb.clear("photos");
  await idb.clear("sync");
  [...urls.keys()].forEach(forget);
}

function forget(cardId: string): void {
  const url = urls.get(cardId);
  if (url) URL.revokeObjectURL(url);
  urls.delete(cardId);
}

/** Eigene Fotos auf diesem Gerät, die noch nicht in Drive liegen. */
export async function photosToUpload(): Promise<string[]> {
  const [photos, notes] = await Promise.all([idb.keys("photos"), idb.entries<Note>("sync")]);
  return photos.filter((id) => owner?.names.has(id) && !hasVersion(notes.get(id)));
}
const hasVersion = (note: Note | undefined): note is { version: string } => note !== undefined && "version" in note;

let running: Promise<void> | null = null;
let again = false;

/**
 * Gleicht Gerät und Drive ab. Läuft nie doppelt und meldet keine Fehler, sondern versucht es später nochmal.
 * Fertig ist es erst, wenn auch die Fotos durch sind, die währenddessen dazukamen.
 */
export function syncPhotos(): Promise<void> {
  if (running) again = true;
  else running = syncAll();
  return running;
}

async function syncAll(): Promise<void> {
  await null; // Erst muss "running" gesetzt sein.
  try {
    do {
      again = false;
      if (owner?.drive) await syncOnce(owner.user);
    } while (again);
  } catch {
    // Kein Netz oder Drive ist gerade nicht erreichbar.
  } finally {
    // Im selben Zug wie das Ende der Schleife, damit kein "again" verloren geht.
    running = null;
  }
}

async function syncOnce(user: string): Promise<void> {
  const files = await driveFiles();
  const notes = await idb.entries<Note>("sync");
  const stopped = () => owner?.user !== user || !owner.drive;

  let replaced = false;
  for (const [card, note] of notes) {
    if (stopped()) return;
    const file = files.get(card);
    if ("remove" in note) {
      if (note.remove !== user) continue;
      if (file) await trashPhoto(file);
      files.delete(card);
      await idb.remove("sync", card);
    } else if (file && file.version !== note.version && !changed.has(card)) {
      // Auf einem anderen Gerät ersetzt: die alte Fassung hier vergessen, die neue lädt beim Anzeigen.
      await idb.remove("photos", card);
      await idb.remove("sync", card);
      forget(card);
      replaced = true;
    }
  }
  if (replaced) announce();

  for (const card of await photosToUpload()) {
    const photo = await idb.get<Blob>("photos", card);
    if (stopped()) return;
    if (!photo) continue;
    changed.delete(card);
    const known = files.get(card);
    const file = known ? await replacePhoto(known, photo) : await uploadPhoto(card, owner!.names.get(card)!, photo);
    files.set(card, file);
    if (!changed.has(card)) await idb.put("sync", card, { version: file.version } satisfies Note);
  }
}
