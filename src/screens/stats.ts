import { type Period, periodStart, summarize } from "../../shared/stats";
import { type View, deleteEntry, submitScan } from "../data";
import { ask, button, el, toast } from "../dom";
import { chooseCan } from "../form";
import { t } from "../texts";
import { messageFor } from "./scan";

let period: Period = "woche";

export function statsScreen(root: HTMLElement, data: View): void {
  const nameOf = (key: string) => data.varieties.find((v) => v.id === key)?.name ?? key;
  const switcher = el("div", "switch");
  const result = el("div", "stats");
  root.append(el("header", "top", el("h1", "", t.tabs.stats)), switcher, result);
  draw();

  function draw(): void {
    switcher.replaceChildren(
      ...(Object.keys(t.periods) as Period[]).map((key) => {
        const node = button(t.periods[key], "", () => {
          period = key;
          draw();
        });
        node.setAttribute("aria-pressed", String(key === period));
        return node;
      }),
    );
    const sum = summarize(data.entries, period, data.today);
    const start = periodStart(period, data.today);
    const entries = data.entries.filter((entry) => entry.day >= start && entry.day <= data.today);
    const list = el("ul", "entries");
    for (const entry of entries) {
      const time = new Date(entry.at).toLocaleString("de-DE", {
        weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin",
      });
      const label = nameOf(entry.varietyId ?? entry.customName ?? "");
      const remove = button(t.delete, "quiet", () => void removeEntry(entry.id));
      remove.ariaLabel = `${t.delete}: ${label}, ${time}`;
      list.append(
        el(
          "li",
          "",
          el(
            "div",
            "",
            el("strong", "", label),
            el("span", "", `${time}, ${entry.ml} ml, ${entry.drunk ? `${entry.mg} mg` : t.notDrunkShort}`),
          ),
          remove,
        ),
      );
    }
    result.replaceChildren(
      el(
        "p",
        "totals",
        el("strong", "", String(sum.cans)),
        ` ${t.cans(sum.cans)} `,
        el("strong", "", sum.mg.toLocaleString("de-DE")),
        ` ${t.mg}`,
      ),
      period === "tag" || !sum.cans ? "" : el("p", "", t.perDay(sum.mgPerDay)),
      sum.favorite === null ? "" : el("p", "", t.favorite(nameOf(sum.favorite))),
      button(t.backfill, "secondary wide", () => void backfill()),
      entries.length ? list : el("p", "empty", t.noEntries),
    );
  }

  async function removeEntry(id: string): Promise<void> {
    if (data.waitingForServer.has(id)) return toast(t.entryWaiting);
    if (!(await ask(t.deleteAsk, t.delete, t.cancel))) return;
    await deleteEntry(id).catch((error: unknown) => toast(messageFor(error)));
  }

  async function backfill(): Promise<void> {
    const choice = await chooseCan({
      title: t.backfill,
      info: t.backfillInfo,
      varieties: data.varieties,
      pastDaysBefore: data.today,
    });
    if (!choice) return;
    try {
      await submitScan({
        id: crypto.randomUUID(),
        barcode: null,
        varietyId: choice.varietyId,
        custom: choice.custom,
        ml: choice.ml,
        drunk: true,
        scannedAt: new Date(`${choice.day}T12:00:00`).getTime(),
        backfill: true,
      });
    } catch (error) {
      toast(messageFor(error));
    }
  }
}
