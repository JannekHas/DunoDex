import { CAFFEINE_HINT_MG } from "../../shared/rules";
import { type Period, caffeineBars, periodStart, summarize } from "../../shared/stats";
import { type View, deleteEntry, submitScan } from "../data";
import { ask, button, el, toast } from "../dom";
import { chooseCan } from "../form";
import { mainHead } from "../head";
import { t } from "../texts";
import { rarityCounts } from "./album";
import { messageFor } from "./scan";

let period: Period = "woche";
/** So viele Einträge stehen da, bis man alle sehen will. */
const SHORT = 4;

export function statsScreen(root: HTMLElement, data: View): void {
  const nameOf = (key: string) => data.varieties.find((v) => v.id === key)?.name ?? key;
  const switcher = el("div", "switch");
  const result = el("div", "stats");
  /** Alles, was vom Zeitraum abhängt, liegt mit dem Schalter in einer Box. */
  const box = el("section", "glass period");
  let all = false;
  root.append(mainHead(t.tabs.stats), result);
  draw();

  function draw(): void {
    switcher.replaceChildren(
      ...(Object.keys(t.periods) as Period[]).map((key) => {
        const node = button(t.periods[key], "", () => {
          period = key;
          all = false;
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
    for (const entry of all ? entries : entries.slice(0, SHORT)) {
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
    const more = entries.length > SHORT && !all && button(t.allEntries(entries.length), "quiet", () => {
      all = true;
      draw();
    });
    box.replaceChildren(
      switcher,
      el(
        "div",
        "totals",
        el("p", "", el("strong", "", String(sum.cans)), ` ${t.cans(sum.cans)}`),
        el("p", "", el("strong", "", sum.mg.toLocaleString("de-DE")), " mg Koffein"),
      ),
      ...(sum.cans ? caffeine(sum) : []),
      ...(entries.length ? [el("h2", "", t.entries), list] : [el("p", "", t.noEntries)]),
      more || "",
    );
    result.replaceChildren(
      summarize(data.entries, "tag", data.today).mg >= CAFFEINE_HINT_MG ? el("p", "glass tip", t.caffeineHint) : "",
      box,
      button(t.backfill, "secondary wide", () => void backfill()),
      rarityCounts(t.yourCards, data.cards.map((card) => ({ rarity: card.rarity, count: 1 }))),
    );
  }

  function caffeine(sum: ReturnType<typeof summarize>): HTMLElement[] {
    const info = [period === "tag" ? "" : t.perDay(sum.mgPerDay), sum.favorite === null ? "" : t.favorite(nameOf(sum.favorite))];
    const texts = info.filter(Boolean).map((text) => el("p", "", text));
    const bars = caffeineBars(data.entries, period, data.today);
    if (!bars.length) return texts;
    const most = Math.max(...bars.map((bar) => bar.mg), 1);
    const chart = el("ul", bars.length > 12 ? "bars narrow" : "bars");
    for (const { label, mg, now } of bars) {
      const column = el("i");
      column.style.height = `${(mg / most) * 100}%`;
      const item = el("li", now ? "now" : "", column, el("span", "", label));
      item.title = `${label}: ${mg} mg`;
      chart.append(item);
    }
    return [el("h2", "", period === "jahr" ? t.perMonthTitle : t.perDayTitle), chart, ...texts];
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
