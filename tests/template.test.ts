import { describe, expect, it } from "vitest";
import { CAN, canRect, viewToVideo } from "../src/template";

describe("Schablone", () => {
  it.each([[360, 560], [412, 740], [820, 900], [700, 200]])("passt mittig in %i x %i", (width, height) => {
    const can = canRect({ width, height });
    expect(can.x).toBeGreaterThan(0);
    expect(can.y).toBeGreaterThan(0);
    expect(can.x * 2 + can.width).toBeCloseTo(width);
    expect(can.y * 2 + can.height).toBeCloseTo(height);
    expect(can.width / can.height).toBeCloseTo(CAN.width / CAN.height);
  });
  it("rechnet Hochkant-Video richtig um", () => {
    // 1080x1920 füllt 400x600: Faktor 400/1080, oben und unten wird abgeschnitten.
    const all = viewToVideo({ x: 0, y: 0, width: 400, height: 600 }, { width: 400, height: 600 }, { width: 1080, height: 1920 });
    expect(all.x).toBeCloseTo(0);
    expect(all.y).toBeCloseTo(150);
    expect(all.width).toBeCloseTo(1080);
    expect(all.height).toBeCloseTo(1620);
  });
  it("rechnet Querformat-Video richtig um", () => {
    const all = viewToVideo({ x: 0, y: 0, width: 400, height: 600 }, { width: 400, height: 600 }, { width: 1920, height: 1080 });
    expect(all.x).toBeCloseTo(600);
    expect(all.width).toBeCloseTo(720);
    expect(all.height).toBeCloseTo(1080);
  });
});
