/** Vitrine: bis zu drei Lieblingskarten, die auch Freunde sehen. Dort mit gezeichneter Dose statt Foto. */
import { RARITIES, SHOWCASE_SIZE } from "../../shared/rules";
import type { Card } from "../../shared/types";
import { neonSvg } from "../avatars";
import { type View, saveShowcase } from "../data";
import { button, el, link, svg, toast } from "../dom";
import { findPhotos } from "../photos";
import { go } from "../router";
import { t } from "../texts";
import { cardElement } from "../tilt";
import { type CardChoice, arrangeCards } from "../varieties";
import { head } from "./album";
import { messageFor } from "./scan";

export const showcaseRow = (cards: Card[], own: boolean): HTMLElement =>
  el("div", "showcase-row", ...cards.map((card) => (own ? link(`#/card/${card.id}`, "", cardElement(card)) : cardElement(card))));

const chosen = (data: View): Card[] =>
  data.showcase.flatMap((id) => data.cards.find((card) => card.id === id) ?? []);

/** Kasten auf der Startseite. */
export function showcaseBox(data: View): HTMLElement {
  const cards = chosen(data);
  const edit = link("#/vitrine", "neon-button", svg(neonSvg("stift")));
  edit.ariaLabel = t.editShowcase;
  return el(
    "section",
    "glass showcase",
    el("div", "showcase-head", el("h2", "", t.yourShowcase), cards.length > 0 && edit),
    ...(cards.length
      ? [showcaseRow(cards, true)]
      : [el("p", "", t.showcaseInfo), link("#/vitrine", "button secondary", t.chooseCards)]),
  );
}

const ICON = (path: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`;
const PLUS = ICON("M12 5V19M5 12H19");
const CROSS = ICON("M7 7L17 17M17 7L7 17");

/** Oben die drei Plätze, darunter alle Karten. Eine angetippte Karte kommt in den markierten Platz, auch wenn er voll ist. */
export function showcaseScreen(root: HTMLElement, data: View): void {
  const now = chosen(data);
  const slots = Array.from({ length: SHOWCASE_SIZE }, (_, i) => now[i] ?? null);
  const nextFree = () => slots.indexOf(null);
  let active = Math.max(0, nextFree());

  const row = el("div", "slots");
  const save = button(t.save, "primary", async () => {
    save.disabled = true;
    try {
      await saveShowcase(slots.flatMap((card) => card?.id ?? []));
      go("home");
    } catch (error) {
      toast(messageFor(error));
      save.disabled = false;
    }
  });
  const choices = new Map(data.cards.map((card) => {
    const node = button("", "pick", () => {
      const at = slots.indexOf(card);
      if (at >= 0) return clear(at);
      slots[active] = card;
      if (nextFree() >= 0) active = nextFree();
      draw();
    });
    node.append(cardElement(card), el("span", "in-showcase", t.inShowcase));
    return [card, node];
  }));

  // Die seltensten zuerst, sie sind am ehesten gemeint.
  const filter: CardChoice = { order: "rarest", rarity: "", photo: "", firstOwner: false };
  let photos = new Set<string>();
  const nameOf = (card: Card) => data.varieties.find((v) => v.id === card.varietyId)?.name ?? card.varietyId;
  const grid = el("div", "card-grid choose");
  const none = el("p", "empty", t.noCardFits);
  const firstOwner = button(t.onlyFirstOwner, "toggle", () => {
    filter.firstOwner = !filter.firstOwner;
    firstOwner.ariaPressed = String(filter.firstOwner);
    arrange();
  });
  firstOwner.ariaPressed = "false";
  const filters = el(
    "div",
    "card-filters field",
    picker("order", t.sortBy, t.cardOrders),
    picker("rarity", t.allRarities, { "": t.allRarities, ...Object.fromEntries(RARITIES.map((r) => [r, t.rarity[r]])) }),
    picker("photo", t.photoFilter[""], t.photoFilter),
    firstOwner,
  );
  draw();
  arrange();
  void findPhotos((ids) => {
    photos = ids;
    if (filter.photo) arrange();
  });
  root.append(
    head(t.yourShowcase, "#/home", t.showcaseHint),
    el("div", "rarity-cards", el("div", "slot-bar", row, save), filters, grid, none),
  );

  function picker(key: "order" | "rarity" | "photo", label: string, options: Record<string, string>): HTMLSelectElement {
    const select = el("select");
    select.ariaLabel = label;
    for (const [value, text] of Object.entries(options)) select.append(new Option(text, value));
    select.addEventListener("change", () => {
      Object.assign(filter, { [key]: select.value });
      arrange();
    });
    return select;
  }

  function arrange(): void {
    const cards = arrangeCards(data.cards, filter, photos, nameOf);
    grid.replaceChildren(...cards.map((card) => choices.get(card)!));
    none.hidden = cards.length > 0;
  }

  function clear(at: number): void {
    slots[at] = null;
    active = at;
    draw();
  }

  function draw(): void {
    row.replaceChildren(
      ...slots.map((card, i) => {
        const choose = button("", "slot", () => {
          active = i;
          draw();
        });
        choose.append(card ? cardElement(card) : svg(PLUS));
        choose.ariaPressed = String(i === active);
        choose.ariaLabel = t.slot(i + 1);
        if (!card) return el("div", "", choose);
        const remove = button("", "slot-clear", () => clear(i));
        remove.append(svg(CROSS));
        remove.ariaLabel = t.clearSlot(i + 1);
        return el("div", "", choose, remove);
      }),
    );
    for (const [card, node] of choices) node.ariaPressed = String(slots.includes(card));
  }
}
