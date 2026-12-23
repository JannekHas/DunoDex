import type { Card } from "../../shared/types";
import { OfflineError, changeVariety, openPack, view } from "../data";
import { button, el, link, svg, toast } from "../dom";
import { chooseCan } from "../form";
import { PACK_CUT, packSvg } from "../pack";
import { go } from "../router";
import { t } from "../texts";
import { tiltCard } from "../tilt";
import { messageFor } from "./scan";

export function packScreen(root: HTMLElement, packId: string): () => void {
  const data = view();
  const pack = data?.packs.find((p) => p.id === packId);
  if (!data || !pack) {
    toast(t.packGone);
    queueMicrotask(() => go("home"));
    return () => {};
  }
  /** Beim Aufziehen spürt man alle paar Millimeter eine kleine Rille. */
  const GROOVES = 22;
  let left = false;
  let opening = false;
  let cut = 0;
  let varietyId = pack.varietyId;
  const nameOf = (id: string) => data.varieties.find((v) => v.id === id)?.name ?? "";

  const top = el("div", "pack-top", svg(packSvg()));
  const body = el("div", "pack-body", svg(packSvg()));
  const slot = el("div", "pack-card");
  const line = el("div", "cut-line");
  const node = el("div", "pack", slot, body, top, line);
  node.style.setProperty("--pack-cut", `${PACK_CUT * 100}%`);
  // Die ganze Fläche nimmt den Wisch an, weil man oft neben dem Pack ansetzt.
  const stage = el("div", "pack-stage", node);
  const title = el("h1", "", nameOf(varietyId));
  const actions = el("div", "pack-actions");
  root.append(el("section", "pack-screen", title, stage, actions));
  showClosed();

  let startX: number | null = null;
  stage.addEventListener("pointerdown", (event) => {
    if (opening) return;
    const box = node.getBoundingClientRect();
    if (event.clientY > box.top + box.height * 0.4) return; // nur oben schneiden
    startX = event.clientX;
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener("pointermove", (event) => {
    if (startX === null || opening) return;
    const before = Math.floor(cut * GROOVES);
    setCut(Math.max(cut, Math.abs(event.clientX - startX) / (node.clientWidth * 0.75)));
    if (Math.floor(cut * GROOVES) > before) navigator.vibrate?.(10);
    if (cut >= 1) void open();
  });
  const release = () => {
    startX = null;
    if (!opening) setCut(0);
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);

  return () => {
    left = true;
  };

  function setCut(value: number): void {
    cut = Math.min(1, value);
    node.style.setProperty("--cut", String(cut));
  }

  function showClosed(): void {
    actions.replaceChildren(
      el("p", "tip", t.cutHint),
      el(
        "div",
        "row",
        button(t.wrongVariety, "secondary", () => void change()),
        button(t.cutButton, "primary", () => void open()),
      ),
      link("#/home", "quiet", t.back),
    );
  }

  async function change(): Promise<void> {
    const choice = await chooseCan({
      title: t.changeTitle,
      varieties: data!.varieties,
      selected: varietyId,
      onlyVariety: true,
    });
    if (!choice?.varietyId || opening) return;
    try {
      await changeVariety(packId, choice.varietyId);
      varietyId = choice.varietyId;
      title.textContent = nameOf(varietyId);
    } catch (error) {
      toast(messageFor(error));
    }
  }

  async function open(): Promise<void> {
    if (opening) return;
    opening = true;
    setCut(1);
    actions.replaceChildren();
    let card: Card;
    try {
      card = await openPack(packId);
    } catch (error) {
      if (left) return;
      opening = false;
      setCut(0);
      showClosed();
      toast(error instanceof OfflineError ? t.packNeedsServer : messageFor(error));
      return;
    }
    if (left) return;
    slot.append(tiltCard(card));
    node.classList.add("open");
    // Die Karte liegt erst hinter dem Pack und rutscht heraus. Danach ist sie zum Kippen frei.
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => {
      if (left) return;
      node.classList.add("free");
      actions.replaceChildren(
        el("p", "drawn", t.rarity[card.rarity]),
        el(
          "div",
          "row",
          link(`#/album/${card.varietyId}/${card.rarity}`, "button secondary", t.toAlbum),
          link("#/home", "button primary", t.done),
        ),
      );
    }, calm ? 0 : 1900);
  }
}
