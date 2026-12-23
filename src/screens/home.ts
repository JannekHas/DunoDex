import { RARITIES } from "../../shared/rules";
import type { Card } from "../../shared/types";
import { formatDate } from "../card";
import { type View, packsLeft } from "../data";
import { button, el, link, svg } from "../dom";
import { avatarSvg } from "../avatars";
import { headButton, mainHead } from "../head";
import { install, installWay } from "../install";
import { packSvg } from "../pack";
import { t } from "../texts";
import { tiltCard } from "../tilt";
import { albumEntries, closest, ownedOf } from "../varieties";
import { rarityDashes, tileCan } from "./album";
import { showcaseBox } from "./showcase";

export function homeScreen(root: HTMLElement, data: View): void {
  root.append(mainHead(t.appName, "", t.hello(data.userName), headButton("#/settings", t.profile, avatarSvg(data.avatar!))));

  if (data.packs.length) {
    const many = data.packs.length > 1;
    const tiles = data.packs.map((pack, index) => {
      const name = data.varieties.find((v) => v.id === pack.varietyId)?.name ?? "";
      const item = link(
        `#/pack/${pack.id}`,
        "glass waiting-pack",
        svg(packSvg()),
        el(
          "div",
          "",
          el("h2", "", many ? t.packOf(index + 1, data.packs.length) : t.waiting),
          el("p", "", name),
          data.waitingForServer.has(pack.id) && el("p", "", t.packOffline),
          el("span", "button primary", t.openPack),
        ),
      );
      item.ariaLabel = t.openPackOf(name);
      return item;
    });
    root.append(el("section", many ? "waiting many" : "waiting", ...tiles));
  }

  const last = data.cards[0];
  // Immer nur ein Hinweis auf einmal, und erst nach der ersten Karte.
  if (last && !data.drive && !localStorage.getItem(DRIVE_SEEN)) {
    root.append(hintBox(DRIVE_SEEN, t.driveHint, link("./api/drive/connect", "button secondary", t.driveConnect)));
  } else if (last && installWay() === "button" && !localStorage.getItem(INSTALL_SEEN)) {
    root.append(hintBox(INSTALL_SEEN, t.installHint, button(t.install, "secondary", () => void install())));
  }
  root.append(
    last ? lastCard(data, last) : el("p", "glass empty", t.noCards),
    last ? showcaseBox(data) : "",
    last ? albumProgress(data) : "",
    el("p", "packs-left", t.packsLeft(packsLeft())),
  );
}

function lastCard(data: View, card: Card): HTMLElement {
  const date = formatDate(card.date);
  const facts = el(
    "dl",
    "",
    el("dt", "", t.number),
    el("dd", "", card.number === null ? t.tradeUp : `#${card.number}`),
    el("dt", "", t.drawnOn),
    el("dd", "", date === formatDate(Date.now()) ? t.today : date),
  );
  return el(
    "section",
    "glass last-card",
    tiltCard(card),
    el(
      "div",
      "",
      el("p", "", t.lastCard),
      el("h2", "", data.varieties.find((v) => v.id === card.varietyId)?.name ?? ""),
      el("p", "chip", t.rarity[card.rarity]),
      facts,
    ),
  );
}

/** Wie voll das Album ist und welche Sorten fast komplett sind. */
function albumProgress(data: View): HTMLElement {
  const entries = albumEntries(data.varieties, ownedOf(data));
  const found = entries.filter((entry) => entry.rarities.length).length;
  const bar = el("i");
  bar.style.width = `${(found / entries.length) * 100}%`;
  const near = closest(entries, 3).map(({ variety, rarities }) => {
    const missing = RARITIES.filter((rarity) => !rarities.includes(rarity));
    const text = missing.length === 1 ? t.onlyMissing(t.rarity[missing[0]!]) : t.discoveredOf(rarities.length);
    return link(
      `#/album/${variety.id}`,
      "near",
      tileCan(variety),
      el("div", "", el("strong", "", variety.name), el("span", "", text), rarityDashes(rarities)),
    );
  });
  return el(
    "section",
    "glass progress",
    link("#/album", "", el("h2", "", t.yourAlbum), el("span", "", t.albumProgress(found, entries.length)), el("b", "", bar)),
    ...(near.length ? [el("p", "", t.nearlyDone), ...near] : []),
  );
}

const DRIVE_SEEN = "drive-hinweis";
const INSTALL_SEEN = "installieren-hinweis";

/** Hinweis, der nach „Nicht jetzt“ nicht wiederkommt. */
function hintBox(key: string, text: string, action: HTMLElement): HTMLElement {
  const later = button(t.notNow, "quiet", () => {
    localStorage.setItem(key, "1");
    hint.remove();
  });
  const hint = el("section", "glass hint-box", el("p", "", text), el("div", "row", later, action));
  return hint;
}
