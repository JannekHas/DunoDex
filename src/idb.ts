/** Speicher auf dem Gerät: Fotos und ihr Stand in Drive, noch nicht gesendete Scans und der letzte bekannte Stand. */
type StoreName = "photos" | "sync" | "queue" | "kv";

let database: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("dunodex", 2);
    request.onupgradeneeded = () => {
      for (const name of ["photos", "sync", "queue", "kv"]) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
      }
    };
    request.onsuccess = () => {
      // Eine neuere Fassung in einem anderen Tab darf den Speicher umbauen.
      request.result.onversionchange = () => {
        request.result.close();
        database = null;
      };
      resolve(request.result);
    };
    request.onerror = request.onblocked = () => {
      database = null;
      reject(request.error ?? new Error());
    };
  });
  return database;
}

async function write(name: StoreName, work: (store: IDBObjectStore) => void): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(name, "readwrite");
    work(tx.objectStore(name));
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

async function read<T>(name: StoreName, work: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = work(db.transaction(name).objectStore(name));
    request.onsuccess = () => resolve(request.result as T);
    request.onerror = () => reject(request.error);
  });
}

export const put = (name: StoreName, key: string, value: unknown) =>
  write(name, (store) => store.put(value, key));
export const remove = (name: StoreName, ...keys: string[]) =>
  write(name, (store) => keys.forEach((key) => store.delete(key)));
export const clear = (name: StoreName) => write(name, (store) => store.clear());
export const get = <T>(name: StoreName, key: string) =>
  read<T | undefined>(name, (store) => store.get(key));
export const getAll = <T>(name: StoreName) => read<T[]>(name, (store) => store.getAll());
export const keys = (name: StoreName) => read<string[]>(name, (store) => store.getAllKeys());
export async function entries<T>(name: StoreName): Promise<Map<string, T>> {
  const [ids, values] = await Promise.all([keys(name), getAll<T>(name)]);
  return new Map(ids.map((id, index) => [id, values[index]!]));
}
