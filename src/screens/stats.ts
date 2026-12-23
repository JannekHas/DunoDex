import { CAFFEINE_HINT_MG } from "../../shared/rules";
import { type Period, caffeineBars, summarize } from "../../shared/stats";
import { type View, submitScan } from "../data";
import { button, el, link, svg, toast } from "../dom";
import { chooseCan } from "../form";
import { mainHead } from "../head";
import { t } from "../texts";
import { rarityCounts } from "./album";
import { messageFor } from "./scan";

let period: Period = "woche";

const CHEVRON =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function statsScreen(root: HTMLElement, data: View): void {
  const nameOf = (key: string) => data.varieties.find((v) => v.id === key)?.name ?? key;
  const switcher = el("div", "switch");
  const result = el("div", "stats");
  /** Alles, was vom Zeitraum abhängt, liegt mit dem Schalter in einer Box. */
  const box = el("section", "glass period");
  root.append(mainHead(t.tabs.stats), result);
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
    box.replaceChildren(
      switcher,
      el(
        "div",
        "totals",
        el("p", "", el("strong", "", String(sum.cans)), ` ${t.cans(sum.cans)}`),
        el("p", "", el("strong", "", sum.mg.toLocaleString("de-DE")), " mg Koffein"),
      ),
      ...(sum.cans ? caffeine(sum) : [el("p", "", t.noEntries)]),
    );
    result.replaceChildren(
      summarize(data.entries, "tag", data.today).mg >= CAFFEINE_HINT_MG ? el("p", "glass tip", t.caffeineHint) : "",
      box,
      link("#/stats/entries", "glass more", el("h2", "", t.entries), el("span", "", t.entryCount(data.entries.length)), svg(CHEVRON)),
      rarityCounts(t.yourCards, data.cards.map((card) => ({ rarity: card.rarity, count: 1 }))),
      button(t.backfill, "secondary wide", () => void backfill()),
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
