import { describe, expect, it } from "vitest";
import { RARITIES, dayKey, fuseResult, nextCommonsInRow, pickRarity } from "../shared/rules";
import { caffeineBars, periodStart, summarize } from "../shared/stats";
import type { Entry } from "../shared/types";

const count = (commons: number) => {
  const seen = RARITIES.map(() => 0);
  for (let roll = 0; roll < 1000; roll++) seen[RARITIES.indexOf(pickRarity(commons, roll))]!++;
  return seen;
};

describe("Raritäten", () => {
  it("trifft die Chancen genau", () => expect(count(0)).toEqual([600, 250, 100, 40, 10]));
  it("Pechschutz greift erst nach 5 gewöhnlichen", () => {
    expect(count(4)).toEqual([600, 250, 100, 40, 10]);
    expect(count(5)).toEqual([0, 625, 250, 100, 25]);
  });
  it("trifft langfristig die Kontrollwerte", () => {
    // Anteil der Zeit, die der Zähler auf 0 bis 5 steht, exakt gerechnet statt gewürfelt.
    let share = [1, 0, 0, 0, 0, 0];
    for (let i = 0; i < 500; i++) {
      const next = [0, 0, 0, 0, 0, 0];
      share.forEach((p, commons) => {
        count(commons).forEach((n, r) => {
          next[nextCommonsInRow(commons, RARITIES[r]!)]! += r === 0 && n === 0 ? 0 : (p * n) / 1000;
        });
      });
      share = next.slice(0, 6);
    }
    const total = RARITIES.map((_, r) => share.reduce((sum, p, c) => sum + (p * count(c)[r]!) / 10, 0));
    [58.0, 26.2, 10.5, 4.2, 1.05].forEach((want, r) => expect(total[r]).toBeCloseTo(want, 1));
  });
  it("verschmilzt höchstens bis Episch", () => {
    expect(RARITIES.map(fuseResult)).toEqual(["ungewoehnlich", "selten", "episch", null, null]);
  });
});

describe("Tageswechsel um 2:00 Uhr deutscher Zeit", () => {
  it.each([
    ["2026-12-22T00:59:59Z", "2026-12-21"], // Winter: 1:59:59
    ["2026-12-22T01:00:00Z", "2026-12-22"],
    ["2026-07-01T23:59:59Z", "2026-07-01"], // Sommer: 1:59:59
    ["2026-07-02T00:00:00Z", "2026-07-02"],
    ["2026-03-29T00:59:59Z", "2026-03-28"], // Zeitumstellung: 1:59 springt auf 3:00
    ["2026-03-29T01:00:00Z", "2026-03-29"],
    ["2026-10-25T00:30:00Z", "2026-10-25"], // 2:30 kommt zweimal, beides neuer Tag
    ["2026-10-25T01:30:00Z", "2026-10-25"],
    ["2027-01-01T00:30:00Z", "2026-12-31"],
  ])("%s gehört zu %s", (time, day) => expect(dayKey(Date.parse(time))).toBe(day));
});

describe("Statistik", () => {
  const entry = (day: string, mg: number, varietyId = "a", drunk = true): Entry =>
    ({ id: day + mg, varietyId, customName: null, ml: 500, mg, drunk, at: 0, day, pack: false });
  it("beginnt die Woche am Montag", () => {
    expect(periodStart("woche", "2026-12-22")).toBe("2026-12-21");
    expect(periodStart("woche", "2026-12-27")).toBe("2026-12-21");
  });
  it("lässt nicht Getrunkenes weg", () => {
    const list = [entry("2026-12-22", 160), entry("2026-12-21", 160, "b"), entry("2026-12-21", 80, "b"), entry("2026-12-22", 160, "a", false)];
    expect(summarize(list, "woche", "2026-12-22")).toEqual({ cans: 3, mg: 400, mgPerDay: 200, favorite: "b" });
    expect(summarize(list, "tag", "2026-12-22").mg).toBe(160);
  });
  it("kommt mit null Einträgen klar", () => {
    expect(summarize([], "jahr", "2026-12-22")).toEqual({ cans: 0, mg: 0, mgPerDay: 0, favorite: null });
  });
  it("teilt das Koffein auf Balken auf", () => {
    const list = [entry("2026-12-22", 160), entry("2026-12-22", 100), entry("2026-12-20", 50), entry("2026-11-30", 80), entry("2025-12-22", 70), entry("2026-12-23", 160, "a", false)];
    const week = caffeineBars(list, "woche", "2026-12-23");
    expect(week.map((bar) => bar.mg)).toEqual([0, 260, 0, 0, 0, 0, 0]);
    expect(week.findIndex((bar) => bar.now)).toBe(2);
    const month = caffeineBars(list, "monat", "2026-12-23");
    expect(month).toHaveLength(31);
    expect([month[19]!.mg, month[21]!.mg, month[22]!.now]).toEqual([50, 260, true]);
    expect(caffeineBars(list, "monat", "2028-02-10")).toHaveLength(29);
    const year = caffeineBars(list, "jahr", "2026-12-23");
    expect(year).toHaveLength(12);
    expect([year[10]!.mg, year[11]!.mg, year[11]!.now]).toEqual([80, 310, true]);
    expect(caffeineBars(list, "tag", "2026-12-23")).toEqual([]);
  });
});
