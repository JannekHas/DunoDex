import { FUSE_COUNT, RARITIES, type Rarity, fuseResult } from "../../shared/rules";
import type { Card, Owned, Variety } from "../../shared/types";
import { canSvg } from "../cans";
import { RARITY_COLOR } from "../card";
import { type View, fuse } from "../data";
import { ask, button, el, link, svg, toast } from "../dom";
import { mainHead } from "../head";
import { go } from "../router";
import { shareCard } from "../share";
import { t } from "../texts";
import { cardElement, tiltCard } from "../tilt";
import { type AlbumEntry, type AlbumFilter, albumEntries, ownedOf, searchAlbum } from "../varieties";
import { messageFor } from "./scan";

export const head = (title: string, back: string, info: string) => {
  const arrow = link(back, "icon-button", svg('<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 4L7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'));
  arrow.ariaLabel = t.back;
  return el("header", "top with-back", arrow, el("div", "", el("h1", "", title), el("p", "", info)));
};

/** Dose, die schräg über den Rand ihrer Kachel hinausragt. */
const tileCan = (variety: Variety) =>
  el("div", "tile-can", svg(`<svg viewBox="-30 -30 720 1740" aria-hidden="true">${canSvg(variety.id, variety.color)}</svg>`));

/** Fünf Striche: einer pro Rarität, farbig ab dem Fund. */
function rarityDashes(found: Rarity[]): HTMLElement {
  const dashes = el("span", "dashes");
  for (const rarity of RARITIES) {
    const dash = el("i", found.includes(rarity) ? "on" : "");
    dash.style.setProperty("--rarity", RARITY_COLOR[rarity]);
    dashes.append(dash);
  }
  return dashes;
}

function tile({ variety, cards, rarities }: AlbumEntry, base: string): HTMLElement {
  const known = rarities.length > 0;
  const item = link(
    `${base}/${variety.id}`,
    known ? "tile" : "tile unknown",
    tileCan(variety),
    el("strong", "", variety.name),
    el("small", "", known ? t.count(cards) : t.missingVariety),
    rarityDashes(rarities),
  );
  item.style.setProperty("--variety", variety.color);
  item.ariaLabel = `${variety.name}: ${t.count(cards)}, ${t.discoveredOf(rarities.length)}`;
  return el("li", "", item);
}

/** Balken: wie viele Karten es je Rarität sind. */
export function rarityCounts(title: string, cards: Pick<Owned, "rarity" | "count">[]): HTMLElement {
  const counts = RARITIES.map((rarity) => cards.reduce((sum, card) => sum + (card.rarity === rarity ? card.count : 0), 0));
  const most = Math.max(...counts, 1);
  const list = el("ul", "card-counts");
  for (const [index, rarity] of RARITIES.entries()) {
    const fill = el("i");
    fill.style.width = `${(counts[index]! / most) * 100}%`;
    fill.style.background = RARITY_COLOR[rarity];
    list.append(el("li", "", el("span", "", t.rarity[rarity]), el("b", "", fill), el("strong", "", String(counts[index]))));
  }
  return el("section", "glass", el("h2", "", title), list);
}

export const albumTiles = (entries: AlbumEntry[], base: string): HTMLElement =>
  el("ul", "tiles", ...entries.map((entry) => tile(entry, base)));

const SEARCH =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

/** Suche im Album. Sie bleibt offen, wenn man eine Sorte ansieht und zurückkommt. */
const search = { open: false, text: "", filter: "all" as AlbumFilter };

/** Ebene 1: alle Sorten als Kacheln. */
export function albumScreen(root: HTMLElement, data: View): void {
  const entries = albumEntries(data.varieties, ownedOf(data));
  const discovered = entries.filter((entry) => entry.rarities.length).length;
  const tools = el("div", "album-tools");
  const result = el("div");
  const toggle = button("", "head-button", () => {
    Object.assign(search, { open: !search.open, text: "", filter: "all" });
    draw();
    if (search.open) tools.querySelector("input")!.focus();
  });
  toggle.append(svg(SEARCH));
  toggle.ariaLabel = t.searchAlbum;
  root.append(mainHead(t.tabs.album, t.albumProgress(discovered, entries.length), "", toggle), tools, result);
  draw();

  function draw(): void {
    toggle.ariaExpanded = String(search.open);
    tools.hidden = !search.open;
    tools.replaceChildren();
    if (search.open) {
      const input = el("input");
      input.type = "search";
      input.value = search.text;
      input.placeholder = t.searchHint;
      input.ariaLabel = t.searchAlbum;
      input.autocomplete = "off";
      input.addEventListener("input", () => {
        search.text = input.value;
        list();
      });
      const filters = el("div", "switch");
      for (const key of Object.keys(t.filters) as AlbumFilter[]) {
        const choice = button(t.filters[key], "", () => {
          search.filter = key;
          for (const other of filters.children) other.ariaPressed = String(other === choice);
          list();
        });
        choice.ariaPressed = String(key === search.filter);
        filters.append(choice);
      }
      tools.append(el("label", "field", input), filters);
    }
    list();
  }

  function list(): void {
    const found = searchAlbum(entries, search.text, search.filter);
    result.replaceChildren(found.length ? albumTiles(found, "#/album") : el("p", "empty", t.searchEmpty));
  }
}

/** Kopf und die fünf Raritäten einer Sorte. Mit linkBase führen die entdeckten zu den Karten. */
export function rarityList(data: View, variety: Variety, owned: Owned[], back: string, linkBase = ""): HTMLElement[] {
  const own = owned.filter((item) => item.varietyId === variety.id);
  const list = el("ul", "rarities");
  for (const rarity of RARITIES) {
    const has = own.find((item) => item.rarity === rarity);
    const owner = data.firstOwners.find((o) => o.varietyId === variety.id && o.rarity === rarity);
    // Wer nur Trade-Up-Karten hat, sieht statt der besten Nummer "Trade-Up".
    const best = has && (has.best === null ? t.tradeUp : t.lowest(`#${has.best}`));
    const info = !has ? t.notFound : has.count ? `${t.count(has.count)}, ${best}` : t.allFused;
    const content = [
      el("strong", "", t.rarity[rarity]),
      el("span", "", info),
      owner ? el("span", "", t.firstOwner(owner.name)) : null,
    ];
    const row = has && linkBase
      ? link(`${linkBase}/${rarity}`, "rarity", ...content)
      : el("div", has ? "rarity" : "rarity missing", ...content);
    if (has) row.style.setProperty("--rarity", RARITY_COLOR[rarity]);
    row.dataset.rarity = rarity;
    list.append(el("li", "", row));
  }
  const top = head(variety.name, back, t.discoveredOf(own.length));
  const can = tileCan(variety);
  if (!own.length) can.classList.add("unknown");
  top.append(can);
  return [top, list];
}

/** Ebene 2: die fünf Raritäten einer Sorte. */
export function varietyScreen(root: HTMLElement, data: View, varietyId: string): void {
  const variety = data.varieties.find((v) => v.id === varietyId);
  if (!variety) return go("album");
  root.append(...rarityList(data, variety, ownedOf(data), "#/album", `#/album/${varietyId}`));
}

/** Ebene 3: alle eigenen Karten einer Rarität, dazu das Verschmelzen. */
export function rarityScreen(root: HTMLElement, data: View, varietyId: string, rarity: Rarity): void {
  const variety = data.varieties.find((v) => v.id === varietyId);
  if (!variety || !RARITIES.includes(rarity)) return go("album");
  const cards = data.cards.filter((c) => c.varietyId === varietyId && c.rarity === rarity);
  const target = fuseResult(rarity);
  const content = el("div", "rarity-cards");
  root.append(head(variety.name, `#/album/${varietyId}`, t.rarity[rarity]), content);
  showAll();

  function showAll(): void {
    if (!cards.length) return content.replaceChildren(el("p", "empty", t.noCardsHere));
    const grid = el("div", "card-grid", ...cards.map((card) => link(`#/card/${card.id}`, "", cardElement(card))));
    content.replaceChildren(grid);
    if (target && cards.length >= FUSE_COUNT) content.append(button(t.fuse, "primary wide", pickCards));
  }

  /** Karten zum Antippen. Ab der erlaubten Anzahl geht es weiter. */
  function picker(from: Card[], amount: number, title: (n: number) => string, next: (picked: Card[]) => void): void {
    const picked = new Set<Card>();
    const label = el("p", "question", title(0));
    const go = button(t.fuseNext, "primary", () => next([...picked]));
    go.disabled = true;
    const grid = el("div", "card-grid");
    for (const card of from) {
      const choice = button("", "pick", () => {
        if (picked.has(card)) picked.delete(card);
        else {
          if (amount === 1) picked.clear();
          if (picked.size < amount) picked.add(card);
        }
        for (const [index, node] of [...grid.children].entries()) {
          node.setAttribute("aria-pressed", String(picked.has(from[index]!)));
        }
        label.textContent = title(picked.size);
        go.disabled = picked.size !== amount;
      });
      choice.append(cardElement(card));
      choice.setAttribute("aria-pressed", "false");
      grid.append(choice);
    }
    content.replaceChildren(label, grid, el("div", "row sticky", button(t.cancel, "secondary", showAll), go));
  }

  function pickCards(): void {
    picker(cards, FUSE_COUNT, t.fusePick, (chosen) =>
      picker(chosen, 1, () => t.fusePhoto, ([photo]) => void confirmFuse(chosen, photo!)),
    );
  }

  async function confirmFuse(chosen: Card[], photo: Card): Promise<void> {
    const id = crypto.randomUUID();
    const warning = t.fuseWarn(t.rarity[target!]);
    const first = chosen.some((card) => card.number === 1);
    if (!(await ask(first ? `${t.fuseWarnFirst}\n\n${warning}` : warning, t.fuseYes, t.cancel))) return;
    try {
      const card = await fuse(id, chosen.map((c) => c.id), photo.id);
      go(`card/${card.id}`);
    } catch (error) {
      toast(messageFor(error));
    }
  }
}

export function cardScreen(root: HTMLElement, data: View, cardId: string): void {
  const card = data.cards.find((c) => c.id === cardId);
  if (!card) return go("album");
  const variety = data.varieties.find((v) => v.id === card.varietyId);
  const share = button(t.shareCard, "primary", async () => {
    share.disabled = true;
    try {
      if (await shareCard(card, variety)) toast(t.cardSaved);
    } catch (error) {
      toast(messageFor(error));
    }
    share.disabled = false;
  });
  root.append(
    head(variety?.name ?? "", `#/album/${card.varietyId}/${card.rarity}`, t.rarity[card.rarity]),
    el("section", "single-card", tiltCard(card), el("div", "row", link(`#/photo/${card.id}`, "button secondary", t.replacePhoto), share)),
  );
}
