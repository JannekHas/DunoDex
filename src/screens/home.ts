import { CAFFEINE_HINT_MG } from "../../shared/rules";
import { summarize } from "../../shared/stats";
import { type View, packsLeft } from "../data";
import { button, el, link, svg } from "../dom";
import { install, installWay } from "../install";
import { packSvg } from "../pack";
import { t } from "../texts";
import { tiltCard } from "../tilt";

const GEAR =
  '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" d="M10.3 2.8h3.4l.5 2.6 1.7.7 2.2-1.5 2.4 2.4-1.5 2.2.7 1.7 2.6.5v3.4l-2.6.5-.7 1.7 1.5 2.2-2.4 2.4-2.2-1.5-1.7.7-.5 2.6h-3.4l-.5-2.6-1.7-.7-2.2 1.5-2.4-2.4L5 17l-.7-1.7-2.6-.5v-3.4l2.6-.5L5 9.2 3.5 7l2.4-2.4L8.1 6.1l1.7-.7z" transform="translate(0 -1)"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>';

export function homeScreen(root: HTMLElement, data: View): void {
  const { mg } = summarize(data.entries, "tag", data.today);
  const gear = link("#/settings", "icon-button", svg(GEAR));
  gear.ariaLabel = t.settings;

  const bar = el("div", "caffeine-bar", el("div", "caffeine-fill"));
  bar.style.setProperty("--share", String(Math.min(1, mg / CAFFEINE_HINT_MG)));
  bar.setAttribute("role", "img");
  bar.ariaLabel = `${t.caffeineToday}: ${t.caffeineOf(mg, CAFFEINE_HINT_MG)}`;

  root.append(
    el("header", "top", el("h1", "", t.appName), gear),
    el(
      "section",
      "caffeine",
      el("p", "caffeine-line", el("span", "", t.caffeineToday), el("strong", "", t.caffeineOf(mg, CAFFEINE_HINT_MG))),
      bar,
      mg >= CAFFEINE_HINT_MG && el("p", "tip", t.caffeineHint),
    ),
  );

  if (data.packs.length) {
    const row = el("div", "waiting-row");
    for (const pack of data.packs) {
      const variety = data.varieties.find((v) => v.id === pack.varietyId);
      const waits = data.waitingForServer.has(pack.id);
      const item = link(
        `#/pack/${pack.id}`,
        "waiting-pack",
        svg(packSvg()),
        el("span", "", variety?.name ?? ""),
        waits && el("small", "", t.packOffline),
      );
      item.ariaLabel = t.openPackOf(variety?.name ?? "");
      row.append(item);
    }
    root.append(el("section", "waiting", el("h2", "", t.waiting(data.packs.length)), row));
  }

  const last = data.cards[0];
  // Immer nur ein Hinweis auf einmal, und erst nach der ersten Karte.
  if (last && !data.drive && !localStorage.getItem(DRIVE_SEEN)) {
    root.append(hintBox(DRIVE_SEEN, t.driveHint, link("./api/drive/connect", "button secondary", t.driveConnect)));
  } else if (last && installWay() === "button" && !localStorage.getItem(INSTALL_SEEN)) {
    root.append(hintBox(INSTALL_SEEN, t.installHint, button(t.install, "secondary", () => void install())));
  }
  root.append(
    el(
      "section",
      "last-card",
      last ? tiltCard(last) : el("p", "empty", t.noCards),
      el("p", "packs-left", t.packsLeft(packsLeft())),
    ),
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
  const hint = el("section", "hint-box", el("p", "", text), el("div", "row", later, action));
  return hint;
}
