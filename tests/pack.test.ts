import { expect, test } from "vitest";
import { tear } from "../src/pack";

test("beim Aufziehen wächst der Widerstand bis zum Reißen", () => {
  const steps = Array.from({ length: 11 }, (_, i) => tear(i / 10));
  const moves = steps.slice(1, 10).map((step, i) => step.cut - steps[i]!.cut);
  expect(steps[0]).toEqual({ cut: 0, tension: 0 });
  expect(steps[10]).toEqual({ cut: 1, tension: 1 });
  // Bei gleichem Fingerweg geht der Streifen jedes Mal weniger weit auf, aber nie zurück.
  moves.forEach((move, i) => {
    expect(move).toBeGreaterThan(0);
    if (i) expect(move).toBeLessThan(moves[i - 1]!);
  });
  expect(steps[4]!.tension).toBe(0);
  expect(steps[9]!.tension).toBeGreaterThan(steps[6]!.tension);
  // Kurz vor Schluss bleibt ein spürbarer Rest, der auf einmal reißt.
  expect(tear(0.99).cut).toBeLessThan(0.8);
});
