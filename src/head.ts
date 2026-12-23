import { el, link, svg } from "./dom";

/** Kopf der Hauptseiten. Rechts ist Platz für einen Knopf, zum Beispiel den Avatar auf der Startseite. */
export function mainHead(title: string, info = "", greeting = "", action: HTMLElement | null = null): HTMLElement {
  return el("header", "top", el("div", "", greeting && el("p", "", greeting), el("h1", "", title), info && el("p", "", info)), action);
}

export function headButton(href: string, label: string, icon: string): HTMLElement {
  const node = link(href, "head-button", svg(icon));
  node.ariaLabel = label;
  return node;
}
