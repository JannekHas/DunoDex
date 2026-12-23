import { expect, test } from "vitest";
import { parseColor, textColor } from "../src/recolor";

/** So verändert Samsung Internet Schrift im Dark Mode, gemessen auf einem Handy. */
function samsung(color: string): number[] {
  const [r, g, b] = parseColor(color);
  const light = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const shift = light >= 0.85 ? 0 : (0.29 + 0.71 * (1 - light) - light) * 255;
  return [r, g, b].map((value) => Math.min(255, Math.max(0, Math.round(value + shift))));
}

test("das Modell trifft die gemessenen Werte", () => {
  const near = (color: string, measured: number[]) =>
    samsung(color).forEach((value, i) => expect(Math.abs(value - measured[i]!)).toBeLessThan(4));
  near("rgb(52 46 75)", [220, 214, 243]);
  near("rgb(168 115 255)", [172, 119, 255]);
});

test("Schrift sieht nach dem Umfärben aus wie gewünscht", () => {
  expect(samsung(textColor("rgb(255, 255, 255)"))).toEqual([255, 255, 255]);
  samsung(textColor("rgb(195, 189, 217)")).forEach((value, i) => expect(Math.abs(value - [195, 189, 217][i]!)).toBeLessThan(3));
});

test("liest alle Schreibweisen berechneter Farben", () => {
  expect(parseColor("rgba(1, 2, 3, 0.5)")).toEqual([1, 2, 3, 0.5]);
  expect(parseColor("color(srgb 1 0 0.2 / 0.4)")).toEqual([255, 0, 51, 0.4]);
});
