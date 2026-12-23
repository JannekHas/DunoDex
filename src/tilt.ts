import type { Card } from "../shared/types";
import { cardSvg } from "./card";
import { view } from "./data";
import { el, svg } from "./dom";
import { photoUrl } from "./photos";

/** Karte als Element. Das Foto kommt nach, sobald es vom Gerät geladen ist. */
export function cardElement(card: Card): HTMLElement {
  const variety = view()?.varieties.find((v) => v.id === card.varietyId);
  const node = el("div", "card", svg(cardSvg(card, variety, null)));
  node.dataset.rarity = card.rarity;
  void photoUrl(card.id).then((url) => {
    if (url) node.querySelector(".card-face")?.replaceWith(svg(cardSvg(card, variety, url)));
  });
  return node;
}

/** Große Karte, die man mit dem Finger kippt. Der Schimmer folgt dem Finger. */
export function tiltCard(card: Card): HTMLElement {
  const node = cardElement(card);
  node.classList.add("tilt");
  node.append(el("div", "shine"));
  const move = (event: PointerEvent) => {
    const box = node.parentElement!.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    node.classList.add("held");
    node.style.setProperty("--ry", `${(x - 0.5) * 36}deg`);
    node.style.setProperty("--rx", `${(0.5 - y) * 28}deg`);
    node.style.setProperty("--mx", `${x * 100}%`);
    node.style.setProperty("--my", `${y * 100}%`);
  };
  const release = () => {
    node.classList.remove("held");
    node.style.setProperty("--ry", "0deg");
    node.style.setProperty("--rx", "0deg");
  };
  node.addEventListener("pointerdown", (event) => {
    node.setPointerCapture(event.pointerId);
    move(event);
  });
  node.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse" || node.hasPointerCapture(event.pointerId)) move(event);
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"] as const) {
    node.addEventListener(type, release);
  }
  return el("div", "tilt-space", node);
}
