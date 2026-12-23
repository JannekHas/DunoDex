/** Vitrine: bis zu drei Lieblingskarten, die auch Freunde sehen. Dort mit gezeichneter Dose statt Foto. */
import { RARITIES, SHOWCASE_SIZE } from "../../shared/rules";
import type { Card } from "../../shared/types";
import { neonSvg } from "../avatars";
import { type View, saveShowcase } from "../data";
import { button, el, link, svg, toast } from "../dom";
import { go } from "../router";
import { t } from "../texts";
import { cardElement } from "../tilt";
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

export function showcaseScreen(root: HTMLElement, data: View): void {
  const picked = chosen(data);
  const info = el("p", "", t.showcaseCount(picked.length));
  const top = head(t.yourShowcase, "#/home", "");
  top.querySelector("p")!.replaceWith(info);
  const save = button(t.save, "primary wide", async () => {
    save.disabled = true;
    try {
      await saveShowcase(picked.map((card) => card.id));
      go("home");
    } catch (error) {
      toast(messageFor(error));
      save.disabled = false;
    }
  });
  // Die seltensten zuerst, sie sind am ehesten gemeint.
  const cards = [...data.cards].sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity));
  const grid = el("div", "card-grid choose", ...cards.map((card) => {
    const choice = button("", "pick", () => {
      const at = picked.indexOf(card);
      if (at >= 0) picked.splice(at, 1);
      else if (picked.length < SHOWCASE_SIZE) picked.push(card);
      else return toast(t.showcaseFull);
      choice.ariaPressed = String(at < 0);
      info.textContent = t.showcaseCount(picked.length);
    });
    choice.append(cardElement(card));
    choice.ariaPressed = String(picked.includes(card));
    return choice;
  }));
  root.append(top, el("div", "rarity-cards", grid, el("div", "row sticky", save)));
}
