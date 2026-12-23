import { avatarSvg } from "./avatars";
import type { View } from "./data";
import { el, link, svg } from "./dom";
import { t } from "./texts";

/** Kopf der Hauptseiten. Der Avatar führt zum Profil. */
export function mainHead(data: View, title: string, info = "", greeting = ""): HTMLElement {
  const me = link("#/settings", "head-avatar", svg(avatarSvg(data.avatar!)));
  me.ariaLabel = t.tabs.settings;
  return el("header", "top", el("div", "", greeting && el("p", "", greeting), el("h1", "", title), info && el("p", "", info)), me);
}
