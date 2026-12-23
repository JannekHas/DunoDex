/** Geschlossenes Pack im Stil der Karten. Es sieht immer gleich aus und verrät die Rarität nicht. */
import type { Rarity } from "../shared/rules";
import { TONE, type Tone, focusLines, halftone, neonText, tube } from "./card";
import { CAN_PATH } from "./template";

const W = 630;
const H = 920;
/** Anteil der Höhe, an dem der obere Streifen abgerissen wird. */
export const PACK_CUT = 0.15;

/** Ab diesem Teil des Zugs spannt sich die Folie und zittert, bis sie reißt. */
const TENSE = 0.45;

/**
 * Wie sich das Aufziehen anfühlt. pull ist der Weg des Fingers von 0 bis 1.
 * cut: So weit ist der Streifen auf. Er folgt dem Finger immer schwerer und springt erst beim Reißen auf 1.
 * tension: Spannung von 0 bis 1.
 */
export function tear(pull: number): { cut: number; tension: number } {
  if (pull >= 1) return { cut: 1, tension: 1 };
  return { cut: 0.75 * (1 - (1 - pull) ** 2), tension: Math.max(0, (pull - TENSE) / (1 - TENSE)) };
}

const PINK: Tone = { ...TONE.gewoehnlich, glow: "#ff2f8e", tube: "#ffd3e6", wall: "#160720" };

/** Eine Kachel je Rarität, in deren Farbe. */
const PANELS: [Rarity, string, string][] = [
  ["gewoehnlich", "M28 160H300L268 344L28 380Z", halftone("#3a3b4d", "top", 10)],
  ["ungewoehnlich", "M328 160H602V300L296 346Z", focusLines(50, 210, "#16c26a", 5)],
  ["selten", "M28 408L264 372L214 668L28 680Z", focusLines(64, 230, "#2b7bff", 8)],
  ["episch", "M291 375L602 328V494L262 545Z", focusLines(80, 200, "#b03bff", 13)],
  ["legendaer", "M257 574L602 522V644L242 666Z", focusLines(26, 40, "#ffb300", 31) + focusLines(18, 60, "#fff0a8", 8)],
];
const BOX = "M28 710L602 674V836H28Z";

/** Umriss mit gezackter Schweißnaht oben und unten. */
function outline(): string {
  let path = "M0 16";
  for (let x = 0; x < W; x += 30) path += "l15 -16l15 16";
  path += `V${H - 16}`;
  for (let x = 0; x < W; x += 30) path += "l-15 16l-15 -16";
  return `${path}Z`;
}

let counter = 0;

export function packSvg(): string {
  const id = `pack${++counter}`;
  const middle = 'text-anchor="middle"';
  const ridges = Array.from({ length: 31 }, (_, i) => `M${15 + i * 20} 20V58M${15 + i * 20} 862V900`).join("");
  const tiles = PANELS.map(
    ([rarity, path, art], i) =>
      `<clipPath id="${id}-${i}"><path d="${path}"/></clipPath><g clip-path="url(#${id}-${i})"><path d="${path}" fill="${TONE[rarity].tiles[1]}"/>${art}</g>`,
  ).join("");
  const frames = PANELS.map(([rarity, path]) => tube(path, TONE[rarity].glow, TONE[rarity].tube, 7)).join("");
  return (
    `<svg viewBox="0 0 ${W} ${H}" class="pack-face" aria-hidden="true"><clipPath id="${id}"><path d="${outline()}"/></clipPath>` +
    // Glanz und Schatten der Folie
    `<linearGradient id="${id}-s"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".07" stop-color="#fff" stop-opacity=".02"/><stop offset=".13" stop-color="#fff" stop-opacity=".2"/><stop offset=".2" stop-color="#fff" stop-opacity="0"/><stop offset=".86" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient>` +
    `<g clip-path="url(#${id})"><rect width="${W}" height="${H}" fill="${PINK.wall}"/>${tiles}${frames}` +
    `<g transform="rotate(7 315 410) translate(222 173) scale(.282)"><path d="${CAN_PATH}" fill="${PINK.wall}" stroke="${PINK.wall}" stroke-width="110" stroke-linejoin="round"/>${tube(CAN_PATH, PINK.glow, PINK.tube, 30)}</g>` +
    neonText("?", 312, 480, 210, PINK, middle) +
    `<path d="${BOX}" fill="${PINK.wall}"/>${tube(BOX, PINK.glow, PINK.tube, 7)}` +
    neonText("DunoDex", 315, 802, 116, PINK, middle) +
    `<path d="M0 0H${W}V64H0ZM0 856H${W}V${H}H0Z" fill="#2a0f3a"/><path d="${ridges}" stroke="#5a2a72" stroke-width="5"/>` +
    `<rect width="${W}" height="${H}" fill="url(#${id}-s)"/></g></svg>`
  );
}
