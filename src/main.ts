import "@fontsource/tilt-neon/latin-400.css";
import "@fontsource/dela-gothic-one/latin-400.css";
import "@fontsource/m-plus-rounded-1c/latin-800.css";
import "./style.css";
import type { Rarity } from "../shared/rules";
import { isSignedOut, refresh, start, view } from "./data";
import { button, el, link, svg, toast } from "./dom";
import { installWay, keepOffline, watchInstall } from "./install";
import { photoRevision } from "./photos";
import { keepColors } from "./recolor";
import { currentPath, go } from "./router";
import { prepareScanner } from "./scanner";
import { loginScreen, profileScreen } from "./screens/account";
import { albumScreen, cardScreen, rarityScreen, varietyScreen } from "./screens/album";
import { entriesScreen } from "./screens/entries";
import { feedbackScreen, inboxScreen } from "./screens/feedback";
import { addFriendScreen, friendScreen, friendsScreen, inviteScreen, pendingInvite, rememberInvite } from "./screens/friends";
import { homeScreen } from "./screens/home";
import { packScreen } from "./screens/pack";
import { photoScreen, scanScreen } from "./screens/scan";
import { privacyScreen, settingsScreen } from "./screens/settings";
import { showcaseScreen } from "./screens/showcase";
import { statsScreen } from "./screens/stats";
import { t } from "./texts";

const screen = document.querySelector<HTMLElement>("#app")!;
const nav = el("nav", "tabs");
screen.after(nav);

const ICONS: Record<keyof typeof t.tabs, string> = {
  home: "M4 11L12 4l8 7v9h-5v-6H9v6H4z",
  album: "M5 4h14v16H5zM9 4v16M12.5 9h3.5",
  scan: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8v8M12 8v8M16 8v8",
  stats: "M5 20v-7M12 20V4M19 20v-11",
  friends: "M9 11.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 19.5c.7-3.4 3.200-5 6.500-5s5.800 1.600 6.500 5M15.500 4.800a3.500 3.500 0 010 6.400M18 14.800c2 .7 3.100 2.300 3.500 4.700",
};
for (const [key, label] of Object.entries(t.tabs)) {
  const icon = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="${ICONS[key as keyof typeof ICONS]}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const tab = link(`#/${key}`, "tab", svg(icon));
  tab.ariaLabel = label;
  tab.dataset.tab = key;
  nav.append(tab);
}
const friendsTab = nav.querySelector<HTMLElement>("[data-tab=friends]")!;

const TAB_OF: Record<string, string> = { card: "album", einladung: "friends", vitrine: "home", feedback: "home" };
/** Hier läuft gerade etwas (Kamera, Animation, Auswahl). Neue Daten dürfen den Bildschirm nicht neu aufbauen. */
const BUSY = new Set(["scan", "photo", "pack", "vitrine", "feedback", "datenschutz"]);
/** Eine Einladung, die vor der Anmeldung geöffnet wurde. Danach geht es einmal dort weiter. */
let waitingInvite = pendingInvite();

let cleanUp: () => void = () => {};
let shown = "";
let dataKey = "";
let busy = false;

const keyOf = (data: ReturnType<typeof view>) =>
  JSON.stringify([isSignedOut(), photoRevision(), installWay(), data, [...(data?.waitingForServer ?? [])]]);

function render(): void {
  cleanUp();
  cleanUp = () => {};
  const [name = "home", a = "", b = ""] = currentPath();
  if (name === "drive-verbunden" || name === "drive-fehler") {
    toast(name === "drive-fehler" ? t.driveFailed : t.driveConnected);
    return go("settings");
  }
  if (name === "einladung" && a) rememberInvite(a);
  const moved = shown !== location.hash;
  shown = location.hash;
  const scroll = screen.scrollTop;
  screen.replaceChildren();
  screen.dataset.screen = name;
  for (const tab of nav.querySelectorAll<HTMLElement>(".tab")) {
    if (tab.dataset.tab === (TAB_OF[name] ?? name)) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }

  const data = view();
  const needsProfile = data !== null && (!data.userName || !data.avatar);
  if (data && !needsProfile && name === "home" && waitingInvite) {
    const code = waitingInvite;
    waitingInvite = null;
    return go(`einladung/${code}`);
  }
  const asked = data?.circle.incoming.length ?? 0;
  friendsTab.classList.toggle("news", asked > 0);
  friendsTab.ariaLabel = asked ? t.friendsNews(asked) : t.tabs.friends;
  nav.hidden = !data || needsProfile || name === "scan" || name === "photo" || name === "pack";
  dataKey = keyOf(data);
  busy = name === "datenschutz" || (data !== null && BUSY.has(name));
  if (name === "datenschutz") privacyScreen(screen);
  else if (isSignedOut()) loginScreen(screen, name === "anmeldung-fehler");
  else if (!data) {
    screen.append(
      el("section", "empty", el("p", "", t.needServer), button(t.retry, "primary", () => void refresh())),
    );
    return;
  } else {
    if (data.offline && !BUSY.has(name)) screen.append(el("p", "offline", t.offline));
    if (needsProfile || name === "profil") profileScreen(screen, data);
    else if (name === "scan") cleanUp = scanScreen(screen);
    else if (name === "photo") cleanUp = photoScreen(screen, a);
    else if (name === "pack") cleanUp = packScreen(screen, a);
    else if (name === "album" && b) rarityScreen(screen, data, a, b as Rarity);
    else if (name === "album" && a) varietyScreen(screen, data, a);
    else if (name === "album") albumScreen(screen, data);
    else if (name === "card") cardScreen(screen, data, a);
    else if (name === "friends" && a === "neu") addFriendScreen(screen, data);
    else if (name === "friends" && (a === "feed" || a === "board")) friendsScreen(screen, data, a);
    else if (name === "friends" && a) friendScreen(screen, data, a, b);
    else if (name === "friends") friendsScreen(screen, data, "list");
    else if (name === "vitrine") showcaseScreen(screen, data);
    else if (name === "feedback" && a === "inbox") inboxScreen(screen);
    else if (name === "feedback") feedbackScreen(screen);
    else if (name === "einladung") inviteScreen(screen, a);
    else if (name === "stats" && a === "entries") entriesScreen(screen, data);
    else if (name === "stats") statsScreen(screen, data);
    else if (name === "settings") settingsScreen(screen, data);
    else homeScreen(screen, data);
  }
  screen.scrollTop = moved ? 0 : scroll;
  // Anfragen kommen von anderen, deshalb hier gleich nachsehen.
  if (moved && name === "friends" && (!a || a === "board")) void refresh();
}

window.addEventListener("hashchange", render);
/** Nur neu aufbauen, wenn sich wirklich etwas geändert hat. Eine laufende Auswahl bleibt sonst erhalten. */
function update(): void {
  if (dataKey && !busy && keyOf(view()) !== dataKey) render();
}
watchInstall(update);
keepColors(() => busy);
void start(
  () => (dataKey ? update() : render()),
  (count) => toast(t.packsDenied(count)),
).then(() => keepOffline(() => busy)).catch(() => {});
// Barcode-Leser schon im Hintergrund laden, damit der erste Scan sofort startet.
prepareScanner().catch(() => {});
