/** Unterseite der Statistik: alle Einträge zum Bearbeiten und Löschen. */
import type { Entry } from "../../shared/types";
import { neonSvg } from "../avatars";
import { type View, deleteEntry, editEntry } from "../data";
import { ask, button, el, svg, toast } from "../dom";
import { chooseCan } from "../form";
import { go } from "../router";
import { t } from "../texts";
import { head } from "./album";
import { messageFor } from "./scan";

const dayName = (at: number) =>
  new Date(at).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });

export function entriesScreen(root: HTMLElement, data: View): void {
  const content = el("section", "entry-days");
  root.append(head(t.entries, "#/stats", data.entries.length ? t.entryCount(data.entries.length) : ""), content);
  if (!data.entries.length) content.append(el("p", "glass empty", t.noEntriesYet));

  let day = "";
  let list = el("ul", "entries");
  for (const entry of data.entries) {
    if (entry.day !== day) {
      day = entry.day;
      list = el("ul", "entries");
      content.append(el("section", "glass", el("h2", "", dayName(entry.at)), list));
    }
    list.append(row(entry));
  }

  function row(entry: Entry): HTMLElement {
    const label = data.varieties.find((v) => v.id === entry.varietyId)?.name ?? entry.customName ?? "";
    const edit = icon("stift", `${t.edit}: ${label}`, () => void change(entry));
    const remove = icon("tonne", `${t.delete}: ${label}`, () => void removeEntry(entry));
    const info = `${entry.ml} ml, ${entry.drunk ? `${entry.mg} mg` : t.notDrunkShort}`;
    return el("li", "", el("div", "", el("strong", "", label), el("span", "", info)), edit, remove);
  }

  function icon(name: "stift" | "tonne", label: string, onClick: () => void): HTMLButtonElement {
    const node = button("", "neon-button", onClick);
    node.append(svg(neonSvg(name)));
    node.ariaLabel = label;
    return node;
  }

  async function change(entry: Entry): Promise<void> {
    if (data.waitingForServer.has(entry.id)) return void toast(t.entryWaiting);
    // Das Foto gehört zur Karte oder zum Pack aus diesem Scan.
    const hasPhoto = [...data.cards, ...data.packs].some((item) => item.id === entry.id);
    const opened = entry.pack && !data.packs.some((pack) => pack.id === entry.id);
    const choice = await chooseCan({
      title: t.editEntry,
      varieties: data.varieties,
      selected: entry.varietyId ?? undefined,
      custom: entry.varietyId === null ? { name: entry.customName ?? "", mg: entry.mg } : undefined,
      ml: entry.ml,
      drunk: entry.drunk,
      locked: opened ? t.varietyLocked : undefined,
      newPhoto: hasPhoto ? () => go(`photo/${entry.id}`) : undefined,
    });
    if (!choice) return;
    try {
      const { varietyId, custom, ml, drunk } = choice;
      await editEntry(entry.id, { varietyId, custom, ml, drunk });
      toast(t.entrySaved);
    } catch (error) {
      toast(messageFor(error));
    }
  }

  async function removeEntry(entry: Entry): Promise<void> {
    if (data.waitingForServer.has(entry.id)) return void toast(t.entryWaiting);
    if (!(await ask(t.deleteAsk, t.delete, t.cancel))) return;
    await deleteEntry(entry.id).catch((error: unknown) => toast(messageFor(error)));
  }
}
