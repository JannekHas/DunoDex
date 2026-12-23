import { createHash } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";

/** Nachgestelltes Drive eines Google-Kontos. */
interface FakeFile { id: string; mimeType: string; name: string; appProperties?: { card: string }; parents?: string[]; data?: string; trashed?: boolean }
let files: FakeFile[] = [];
let online = true;
let keyValid = true;
let downloads = 0;
const md5 = (text = "") => createHash("md5").update(text).digest("hex");

const fakeFetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
  if (!online) throw new TypeError("offline");
  if (input === "./api/drive/token") {
    keyValid = true;
    return Response.json({ token: "kurz", seconds: 3600 });
  }
  if (!keyValid) return new Response("", { status: 401 });
  const url = new URL(input);
  const id = url.pathname.split("/files/")[1];
  const file = files.find((f) => f.id === id);
  const show = (f: FakeFile) => Response.json({ id: f.id, mimeType: f.mimeType, appProperties: f.appProperties, md5Checksum: md5(f.data) });
  if (init.method === "POST") {
    let about: Partial<FakeFile>;
    let data: string | undefined;
    if (url.pathname.startsWith("/upload")) {
      const parts = (await (init.body as Blob).text()).split(/--dunodex-[\w-]+(?:--|\r\n)/);
      about = JSON.parse(parts[1]!.split("\r\n\r\n")[1]!);
      data = parts[2]!.split("\r\n\r\n")[1]!.replace(/\r\n$/, "");
    } else about = JSON.parse(init.body as string);
    const created = { id: `f${files.length + 1}`, mimeType: "image/webp", name: "", ...about, data } as FakeFile;
    files.push(created);
    return show(created);
  }
  if (init.method === "PATCH") {
    if (url.pathname.startsWith("/upload")) file!.data = await (init.body as Blob).text();
    else Object.assign(file!, JSON.parse(init.body as string));
    return show(file!);
  }
  if (file) {
    downloads++;
    return new Response(file.data);
  }
  return Response.json({
    files: files.filter((f) => !f.trashed).map((f) => ({ id: f.id, mimeType: f.mimeType, appProperties: f.appProperties, md5Checksum: f.data && md5(f.data) })),
  });
};

/** Ein Gerät mit eigenem Speicher. Die App-Module werden dafür frisch geladen. */
async function device() {
  const stores: Record<string, Map<string, unknown>> = { photos: new Map(), sync: new Map(), queue: new Map(), kv: new Map() };
  vi.resetModules();
  vi.doMock("../src/idb", () => ({
    put: async (s: string, k: string, v: unknown) => void stores[s]!.set(k, v),
    get: async (s: string, k: string) => stores[s]!.get(k),
    remove: async (s: string, ...ks: string[]) => ks.forEach((k) => stores[s]!.delete(k)),
    clear: async (s: string) => stores[s]!.clear(),
    keys: async (s: string) => [...stores[s]!.keys()],
    entries: async (s: string) => new Map(stores[s]),
  }));
  const photos = await import("../src/photos");
  const change = vi.fn();
  const own = (cards: string[], drive = true, user = "j") =>
    photos.setPhotoOwner({ user, drive, names: new Map(cards.map((c) => [c, `${c}.webp`])) }, change);
  const text = async (card: string) => (stores.photos!.get(card) as Blob | undefined)?.text();
  return { ...photos, own, text, change, stores };
}
const photo = (text: string) => new Blob([text], { type: "image/webp" });
const inDrive = () => files.filter((f) => !f.trashed && f.appProperties).map((f) => `${f.appProperties!.card}=${f.data}`).sort();
const settle = () => new Promise((done) => setTimeout(done, 20));
const later = () => vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);

beforeEach(() => {
  vi.restoreAllMocks();
  [files, online, keyValid, downloads] = [[], true, true, 0];
  vi.stubGlobal("fetch", fakeFetch);
  let n = 0;
  URL.createObjectURL = () => `blob:${++n}`;
  URL.revokeObjectURL = () => {};
});

test("Foto vom Handy erscheint am PC, in einem einzigen Ordner", async () => {
  const [handy, pc] = [await device(), await device()];
  handy.own(["a", "b"]);
  await handy.savePhoto("a", photo("A"));
  await handy.savePhoto("b", photo("B"));
  await settle();
  expect(inDrive()).toEqual(["a=A", "b=B"]);
  expect(files.filter((f) => f.mimeType.endsWith("folder"))).toHaveLength(1);
  expect(files.find((f) => f.data === "A")!.parents).toEqual([files[0]!.id]);
  pc.own(["a", "b"]);
  expect(await Promise.all([pc.photoUrl("a"), pc.photoUrl("a")])).not.toContain(null);
  expect(await pc.text("a")).toBe("A");
  expect(downloads).toBe(1);
  await pc.syncPhotos();
  expect(inDrive()).toEqual(["a=A", "b=B"]);
});
test("alte Fotos kommen nach dem Verbinden nach, fremde nie", async () => {
  const handy = await device();
  handy.stores.photos!.set("alt", photo("alt"));
  handy.stores.photos!.set("fremd", photo("fremd"));
  handy.own(["alt"], false);
  await handy.syncPhotos();
  expect(files).toEqual([]);
  expect(await handy.photosToUpload()).toEqual(["alt"]);
  handy.own(["alt"]);
  await handy.syncPhotos();
  expect(inDrive()).toEqual(["alt=alt"]);
  expect(await handy.photosToUpload()).toEqual([]);
});
test("ohne Netz bleibt alles liegen und wird nachgeholt", async () => {
  const handy = await device();
  handy.own(["a"]);
  online = false;
  await handy.savePhoto("a", photo("A"));
  await settle();
  expect(await handy.photosToUpload()).toEqual(["a"]);
  online = true;
  await handy.syncPhotos();
  expect(inDrive()).toEqual(["a=A"]);
});
test("abgelaufener Schlüssel wird einmal erneuert", async () => {
  const handy = await device();
  handy.own(["a", "b"]);
  await handy.savePhoto("a", photo("A"));
  await settle();
  keyValid = false;
  await handy.savePhoto("b", photo("B"));
  await settle();
  expect(inDrive()).toEqual(["a=A", "b=B"]);
});
test("ersetztes Foto kommt auf dem anderen Gerät an", async () => {
  const [handy, pc] = [await device(), await device()];
  handy.own(["a"]);
  pc.own(["a"]);
  await handy.savePhoto("a", photo("alt"));
  await settle();
  await pc.photoUrl("a");
  await handy.savePhoto("a", photo("neu"));
  await settle();
  expect(inDrive()).toEqual(["a=neu"]);
  later();
  await pc.syncPhotos();
  expect(pc.change).toHaveBeenCalled();
  await pc.photoUrl("a");
  expect(await pc.text("a")).toBe("neu");
  expect(inDrive()).toEqual(["a=neu"]);
});
test("Verschmelzen am PC: gewähltes Foto bleibt, die anderen landen im Papierkorb", async () => {
  const [handy, pc] = [await device(), await device()];
  handy.own(["a", "b"]);
  await handy.savePhoto("a", photo("A"));
  await handy.savePhoto("b", photo("B"));
  await settle();
  pc.own(["a", "b"]);
  await pc.copyPhoto("b", "neu");
  await pc.removePhotos("a", "b");
  pc.own(["neu"]);
  await pc.syncPhotos();
  expect(inDrive()).toEqual(["neu=B"]);
  expect(files.filter((f) => f.trashed)).toHaveLength(2);
  later();
  handy.own(["neu"]);
  await handy.syncPhotos();
  expect(inDrive()).toEqual(["neu=B"]);
});
test("Verschmelzen ohne Netz bricht ab, statt das Foto zu verlieren", async () => {
  const pc = await device();
  pc.own(["a"]);
  online = false;
  await expect(pc.copyPhoto("a", "neu")).rejects.toThrow();
});
test("Kontowechsel: Löschwünsche des einen gelten nicht im Drive des anderen", async () => {
  const handy = await device();
  handy.own(["a"]);
  await handy.savePhoto("a", photo("A"));
  await settle();
  online = false;
  await handy.removePhotos("a");
  online = true;
  handy.own([], true, "m");
  await handy.syncPhotos();
  expect(inDrive()).toEqual(["a=A"]);
  handy.own([], true, "j");
  await handy.syncPhotos();
  expect(inDrive()).toEqual([]);
});
