import { CAFFEINE_HINT_MG, RARITIES } from "../../shared/rules";
import { type Period, caffeineBars, periodStart, summarize } from "../../shared/stats";
import { RARITY_COLOR } from "../card";
import { type View, deleteEntry, submitScan } from "../data";
import { ask, button, el, toast } from "../dom";
import { chooseCan } from "../form";
import { mainHead } from "../head";
import { t } from "../texts";
import { messageFor } from "./scan";

let period: Period = "woche";

export function statsScreen(root: HTMLElement, data: View): void {
  const nameOf = (key: string) => data.varieties.find((v) => v.id === key)?.name ?? key;
  const switcher = el("div", "switch");
  const result = el("div", "stats");
  root.append(mainHead(data, t.tabs.stats), switcher, result);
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
        "div",
        "totals",
        el("div", "glass", el("p", "", t.cans(sum.cans)), el("strong", "", String(sum.cans))),
        el("div", "glass", el("p", "", t.caffeineTitle), el("strong", "", sum.mg.toLocaleString("de-DE"), el("small", "", " mg"))),
      ),
      summarize(data.entries, "tag", data.today).mg >= CAFFEINE_HINT_MG ? el("p", "glass tip", t.caffeineHint) : "",
      sum.cans ? caffeine(sum) : "",
      ownCards(),
      button(t.backfill, "secondary wide", () => void backfill()),
      entries.length ? el("section", "glass", el("h2", "", t.entries), list) : el("p", "empty", t.noEntries),
    );
  }

  function caffeine(sum: ReturnType<typeof summarize>): HTMLElement | string {
    const info = [period === "tag" ? "" : t.perDay(sum.mgPerDay), sum.favorite === null ? "" : t.favorite(nameOf(sum.favorite))];
    const texts = info.filter(Boolean).map((text) => el("p", "", text));
    const bars = caffeineBars(data.entries, period, data.today);
    if (!bars.length) return el("section", "glass", ...texts);
    const most = Math.max(...bars.map((bar) => bar.mg), 1);
    const chart = el("ul", bars.length > 12 ? "bars narrow" : "bars");
    for (const { label, mg, now } of bars) {
      const column = el("i");
      column.style.height = `${(mg / most) * 100}%`;
      const item = el("li", now ? "now" : "", column, el("span", "", label));
      item.title = `${label}: ${mg} mg`;
      chart.append(item);
    }
    return el("section", "glass", el("h2", "", period === "jahr" ? t.perMonthTitle : t.perDayTitle), chart, ...texts);
  }

  /** Eigene Karten nach Rarität, unabhängig vom Zeitraum. */
  function ownCards(): HTMLElement {
    const counts = RARITIES.map((rarity) => data.cards.filter((card) => card.rarity === rarity).length);
    const most = Math.max(...counts, 1);
    const list = el("ul", "card-counts");
    for (const [index, rarity] of RARITIES.entries()) {
      const fill = el("i");
      fill.style.width = `${(counts[index]! / most) * 100}%`;
      fill.style.background = RARITY_COLOR[rarity];
      list.append(el("li", "", el("span", "", t.rarity[rarity]), el("b", "", fill), el("strong", "", String(counts[index]))));
    }
    return el("section", "glass", el("h2", "", t.yourCards), list);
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
