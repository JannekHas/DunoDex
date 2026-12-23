import type { Card } from "../../shared/types";
import { OfflineError, changeVariety, openPack, view } from "../data";
import { button, el, link, svg, toast } from "../dom";
import { chooseCan } from "../form";
import { PACK_CUT, packSvg, tear } from "../pack";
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
  /** Am Anfang spürt man einzelne Rillen, unter Spannung ein Zittern, das bis zum Reißen stärker wird. */
  const GROOVES = 20;
  /** Handys können im Browser nur an und aus. Je länger jeder Stoß im Takt, desto stärker fühlt es sich an. */
  const BEAT = 50;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let left = false;
  let opening = false;
  let pull = 0;
  let trembling: ReturnType<typeof setInterval> | undefined;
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
    const before = Math.floor(pull * GROOVES);
    setPull(Math.max(pull, Math.abs(event.clientX - startX) / (node.clientWidth * 0.85)));
    if (pull >= 1) {
      void open();
      navigator.vibrate?.(140);
    } else if (tear(pull).tension > 0) trembling ??= setInterval(tremble, BEAT);
    else if (Math.floor(pull * GROOVES) > before) navigator.vibrate?.(10);
  });
  const release = () => {
    startX = null;
    if (opening) return;
    relax();
    setPull(0);
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);

  return () => {
    left = true;
    relax();
  };

  function setPull(value: number): void {
    pull = Math.min(1, value);
    node.style.setProperty("--cut", String(tear(pull).cut));
  }

  function tremble(): void {
    const { tension } = tear(pull);
    navigator.vibrate?.(Math.round(10 + tension * (BEAT - 12)));
    if (calm) return;
    const shake = (size: number) => ((Math.random() - 0.5) * 2 * size * tension ** 1.5).toFixed(2);
    node.style.transform = `translate(${shake(7)}px, ${shake(5)}px) rotate(${shake(2.2)}deg)`;
  }

  function relax(): void {
    if (trembling === undefined) return;
    clearInterval(trembling);
    trembling = undefined;
    navigator.vibrate?.(0);
    node.style.transform = "";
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
    relax();
    setPull(1);
    actions.replaceChildren();
    let card: Card;
    try {
      card = await openPack(packId);
    } catch (error) {
      if (left) return;
      opening = false;
      setPull(0);
      showClosed();
      toast(error instanceof OfflineError ? t.packNeedsServer : messageFor(error));
      return;
    }
    if (left) return;
    slot.append(tiltCard(card));
    node.classList.add("open");
    // Die Karte liegt erst hinter dem Pack und rutscht heraus. Danach ist sie zum Kippen frei.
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
