/** Installieren auf dem Startbildschirm, Start ohne Netz und das Übernehmen neuer Fassungen. */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}

let offer: InstallEvent | null = null;
let onChange: () => void = () => {};

const installed = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const isApple = () =>
  /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** "button": Der Browser kann direkt installieren. "apple": geht nur von Hand über das Teilen-Menü. */
export function installWay(): "button" | "apple" | null {
  if (installed()) return null;
  if (offer) return "button";
  return isApple() ? "apple" : null;
}

export async function install(): Promise<void> {
  const event = offer;
  offer = null; // Der Browser erlaubt die Rückfrage nur einmal.
  onChange();
  await event?.prompt();
}

/** Muss früh laufen, der Browser meldet sich nur einmal. */
export function watchInstall(change: () => void): void {
  onChange = change;
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, () => (touched = true), true);
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = event as InstallEvent;
    change();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    change();
  });
}

/** Hat der Nutzer seit dem Öffnen schon etwas getan? */
let touched = false;

/**
 * Legt die App auf dem Gerät ab und sucht bei jedem Öffnen nach einer neuen Fassung.
 * Die übernimmt sofort, solange noch nichts angetippt wurde, sonst beim Weglegen der App.
 * Läuft gerade etwas (Kamera, Pack), wartet sie.
 */
export async function keepOffline(isBusy: () => boolean): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // Bittet den Browser, Fotos und wartende Scans bei knappem Speicher nicht wegzuräumen.
  void navigator.storage?.persist?.().catch(() => {});
  const registration = await navigator.serviceWorker.register("./worker.js", { updateViaCache: "none" });
  let takingOver = false;
  const takeOver = () => {
    if (!registration.waiting || isBusy() || (touched && !document.hidden)) return;
    takingOver = true;
    registration.waiting.postMessage("uebernehmen");
  };
  const watch = () => registration.installing?.addEventListener("statechange", takeOver);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (takingOver) location.reload();
  });
  registration.addEventListener("updatefound", watch);
  watch();
  takeOver();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      touched = false;
      void registration.update().catch(() => {});
    }
    takeOver();
  });
}
