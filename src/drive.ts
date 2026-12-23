/**
 * Spricht direkt mit dem Google Drive des Nutzers, ohne Umweg über den DunoDex-Server.
 * Die Erlaubnis gilt nur für Dateien, die DunoDex selbst angelegt hat.
 */
const FILES = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER_TYPE = "application/vnd.google-apps.folder";

export interface DrivePhoto {
  id: string;
  /** Prüfsumme des Bildes. Ändert sie sich, wurde das Foto ersetzt. */
  version: string;
}
interface DriveFile {
  id: string;
  mimeType: string;
  md5Checksum?: string;
  appProperties?: { card?: string };
}

let access: { token: string; until: number } | null = null;
let folder: Promise<string> | null = null;

/** Vergisst alles, was zum angemeldeten Konto gehört. */
export function forgetDrive(): void {
  access = null;
  folder = null;
}

async function token(): Promise<string> {
  if (access && access.until > Date.now()) return access.token;
  const response = await fetch("./api/drive/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(15_000),
  });
  const data = response.ok ? ((await response.json()) as { token: string | null; seconds: number }) : null;
  if (!data?.token) throw new Error();
  access = { token: data.token, until: Date.now() + (data.seconds - 60) * 1000 };
  return data.token;
}

async function call(url: string, init: RequestInit = {}, again = true): Promise<Response> {
  const headers = { ...(init.headers as Record<string, string>), authorization: `Bearer ${await token()}` };
  const response = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(60_000) });
  if (response.status === 401 && again) {
    access = null;
    return call(url, init, false);
  }
  if (!response.ok) throw new Error();
  return response;
}

const json = { "content-type": "application/json" };

/** Alle Fotos in Drive, nach Karte. */
export async function listPhotos(): Promise<Map<string, DrivePhoto>> {
  const photos = new Map<string, DrivePhoto>();
  let known: string | null = null;
  let page = "";
  do {
    const query = new URLSearchParams({
      q: "trashed = false",
      orderBy: "createdTime",
      pageSize: "1000",
      fields: "nextPageToken, files(id, mimeType, md5Checksum, appProperties)",
      ...(page && { pageToken: page }),
    });
    const data = (await (await call(`${FILES}?${query}`)).json()) as { files: DriveFile[]; nextPageToken?: string };
    for (const file of data.files) {
      if (file.mimeType === FOLDER_TYPE) known ??= file.id;
      else if (file.appProperties?.card) photos.set(file.appProperties.card, { id: file.id, version: file.md5Checksum ?? "" });
    }
    page = data.nextPageToken ?? "";
  } while (page);
  folder = known === null ? null : Promise.resolve(known);
  return photos;
}

function photoFolder(): Promise<string> {
  folder ??= call(`${FILES}?fields=id`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ name: "DunoDex", mimeType: FOLDER_TYPE }),
  }).then(async (response) => ((await response.json()) as { id: string }).id);
  folder.catch(() => (folder = null));
  return folder;
}

export async function uploadPhoto(card: string, name: string, photo: Blob): Promise<DrivePhoto> {
  const boundary = `dunodex-${crypto.randomUUID()}`;
  const about = { name, parents: [await photoFolder()], appProperties: { card } };
  const body = new Blob([
    `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(about)}\r\n`,
    `--${boundary}\r\ncontent-type: ${photo.type}\r\n\r\n`, photo, `\r\n--${boundary}--`,
  ]);
  return toPhoto(
    await call(`${UPLOAD}?uploadType=multipart&fields=id,md5Checksum`, {
      method: "POST",
      headers: { "content-type": `multipart/related; boundary=${boundary}` },
      body,
    }),
  );
}

export async function replacePhoto(file: DrivePhoto, photo: Blob): Promise<DrivePhoto> {
  return toPhoto(
    await call(`${UPLOAD}/${file.id}?uploadType=media&fields=id,md5Checksum`, {
      method: "PATCH",
      headers: { "content-type": photo.type },
      body: photo,
    }),
  );
}

async function toPhoto(response: Response): Promise<DrivePhoto> {
  const file = (await response.json()) as DriveFile;
  return { id: file.id, version: file.md5Checksum ?? "" };
}

export const downloadPhoto = async (file: DrivePhoto): Promise<Blob> =>
  (await call(`${FILES}/${file.id}?alt=media`)).blob();

/** Legt eine Datei in den Papierkorb von Drive. Dort lässt sie sich 30 Tage lang zurückholen. */
const trash = (id: string) =>
  call(`${FILES}/${id}?fields=id`, { method: "PATCH", headers: json, body: JSON.stringify({ trashed: true }) });
export const trashPhoto = async (file: DrivePhoto): Promise<void> => void (await trash(file.id));

export async function trashFolder(): Promise<void> {
  await listPhotos();
  if (folder) await trash(await folder);
  folder = null;
}
