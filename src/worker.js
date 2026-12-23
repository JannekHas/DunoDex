/**
 * Läuft im Hintergrund des Browsers und liefert die App-Dateien vom Gerät, damit DunoDex ohne Netz startet.
 * Beim Bauen trägt vite.config.ts die Fassung und die Dateiliste ein. Alles unter /api und Google bleibt unberührt.
 */
const PREFIX = "dunodex-";
const CACHE = PREFIX + "__VERSION__";
const FILES = __FILES__;
const paths = new Set(FILES.map((file) => new URL(file, self.location.href).pathname));

self.addEventListener("install", (event) => {
  // Dateien in assets/ tragen ihre Prüfsumme im Namen und dürfen aus dem normalen Browserspeicher kommen.
  const requests = FILES.map((file) => new Request(file, { cache: file.startsWith("./assets/") ? "default" : "reload" }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

// Die App entscheidet, wann die neue Fassung übernimmt.
self.addEventListener("message", (event) => {
  if (event.data === "uebernehmen") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  const old = (name) => name.startsWith(PREFIX) && name !== CACHE;
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter(old).map((name) => caches.delete(name)))));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !paths.has(url.pathname)) return;
  const options = { cacheName: CACHE, ignoreSearch: true, ignoreVary: true };
  event.respondWith(caches.match(request, options).then((found) => found ?? fetch(request)));
});
