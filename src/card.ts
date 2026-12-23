/**
 * Die fünf Kartendesigns: Comic-Kacheln mit Neonröhren und ein abgesetzter, schräger Kasten unten.
 * Jede Karte ist ein SVG und lässt sich dadurch beliebig groß zeigen.
 */
import { RARITIES, type Rarity } from "../shared/rules";
import type { Card, Variety } from "../shared/types";
import { esc } from "./dom";
import { CAN, CAN_PATH } from "./template";
import { t } from "./texts";

const W = 630;
const H = 880;
const CX = W / 2;
const CY = 372;
const INK = "#191b3a";

export const RARITY_COLOR: Record<Rarity, string> = {
  gewoehnlich: "#8e96a6",
  ungewoehnlich: "#2faa5e",
  selten: "#2f6fe0",
  episch: "#8d3fd6",
  legendaer: "#ff9a1a",
};

/** Feste "Zufallszahlen", damit das Design bei jedem Laden gleich aussieht. */
function seeded(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}
const n = (value: number) => value.toFixed(1);

/** Speedlines, die von außen auf die Dose zulaufen. */
export function focusLines(count: number, hole: number, fill: string, seed: number): string {
  const random = seeded(seed);
  let path = "";
  for (let i = 0; i < count; i++) {
    const angle = ((i + random() * 0.8) / count) * Math.PI * 2;
    const spread = 0.008 + random() * 0.022;
    const inner = hole * (0.85 + random() * 0.5);
    const point = (a: number, r: number) => `${n(CX + Math.cos(a) * r)} ${n(CY + Math.sin(a) * r * 1.25)}`;
    path += `M${point(angle, inner)}L${point(angle - spread, 800)}L${point(angle + spread, 800)}Z`;
  }
  return `<path d="${path}" fill="${fill}"/>`;
}

/** Schräge Geschwindigkeitsstreifen. */
function slashes(fill: string, seed: number): string {
  const random = seeded(seed);
  let path = "";
  for (let i = 0; i < 26; i++) {
    const x = -300 + i * 42 + random() * 30;
    const width = 3 + random() * 16;
    const top = random() * 260;
    const length = 300 + random() * 700;
    path += `M${n(x + 380 - top * 0.42)} ${n(top)}l${n(width)} 0l${n(-length * 0.42)} ${n(length)}Z`;
  }
  return `<path d="${path}" fill="${fill}"/>`;
}

/** Rasterpunkte wie im Manga-Druck, die zu einer Seite hin größer werden. */
export function halftone(fill: string, from: "top" | "bottom", max: number): string {
  let rows = "";
  for (let row = 0; row < 24; row++) {
    const radius = max * (1 - row / 24);
    const y = from === "top" ? row * 19 : H - row * 19;
    // Ein Pfad je Zeile: Striche ohne Länge mit runden Enden sind Punkte. Das hält das Album flüssig.
    let dots = "";
    for (let x = row % 2 ? 0 : 19; x <= W; x += 38) dots += `M${x} ${y}h0`;
    rows += `<path d="${dots}" stroke-width="${n(radius * 2)}"/>`;
  }
  return `<g fill="none" stroke="${fill}" stroke-linecap="round">${rows}</g>`;
}

function sparkles(count: number, seed: number): string {
  const random = seeded(seed);
  let out = "";
  for (let i = 0; i < count; i++) {
    const x = 40 + random() * 550;
    const y = 40 + random() * 640;
    const size = 8 + random() * 20;
    const s = (f: number) => n(size * f);
    out +=
      `<path class="sparkle" style="animation-delay:${n(-random() * 3)}s;transform-origin:${n(x)}px ${n(y)}px" ` +
      `d="M${n(x)} ${n(y - size)}q${s(0.12)} ${s(0.88)} ${s(1)} ${s(1)}q${s(-0.88)} ${s(0.12)} ${s(-1)} ${s(1)}` +
      `q${s(-0.12)} ${s(-0.88)} ${s(-1)} ${s(-1)}q${s(0.88)} ${s(-0.12)} ${s(1)} ${s(-1)}Z" fill="#fff"/>`;
  }
  return out;
}

/** Dose als Sticker: dicker weißer Rand, darin das Foto oder ein Platzhalter. */
function canSticker(photo: string | null, color: string): string {
  const [x, y, height] = [326, 362, 610];
  const scale = height / CAN.height;
  const move = `translate(${n(x - (CAN.width * scale) / 2)} ${n(y - height / 2)}) scale(${scale.toFixed(4)})`;
  const inside = photo
    ? `<image href="${esc(photo)}" width="${CAN.width}" height="${CAN.height}" preserveAspectRatio="none"/>`
    : placeholderCan(color);
  return (
    `<g transform="rotate(7 ${x} ${y}) ${move}">` +
    `<path d="${CAN_PATH}" transform="translate(34 42)" fill="${INK}" stroke="${INK}" stroke-width="104" stroke-linejoin="round" opacity=".28"/>` +
    `<path d="${CAN_PATH}" fill="#fff" stroke="#fff" stroke-width="104" stroke-linejoin="round"/>${inside}</g>`
  );
}

/** Neutrale Dose in der Sortenfarbe, bewusst ohne Logo oder echtes Dosendesign. */
export function placeholderCan(color: string): string {
  return (
    `<path d="${CAN_PATH}" fill="${esc(color)}"/>` +
    `<path d="M75 40Q330 0 585 40L585 75Q650 130 660 215H0Q10 130 75 75Z" fill="#c9d0da"/>` +
    `<path d="M0 1540H660Q650 1610 590 1650Q330 1700 70 1650Q10 1610 0 1540Z" fill="#c9d0da"/>` +
    `<path d="M0 1120L660 700V940L0 1360Z" fill="#fff" opacity=".35"/>` +
    `<path d="M70 215H165V1540H70Z" fill="#fff" opacity=".3"/><path d="M560 215H660V1540H560Z" fill="${INK}" opacity=".16"/>`
  );
}

export interface Tone {
  glow: string;
  tube: string;
  wall: string;
  /** Grundtöne der Kacheln, von dunkel nach hell. */
  tiles: [string, string, string];
  /** Zweite Röhrenfarbe, nur bei Episch und Legendär. */
  second?: string;
}
export const TONE: Record<Rarity, Tone> = {
  gewoehnlich: { glow: "#8c93a8", tube: "#d6dae6", wall: "#121119", tiles: ["#1d1c28", "#2a2a39", "#3a3b4d"] },
  ungewoehnlich: { glow: "#16c26a", tube: "#c4ffdb", wall: "#04150f", tiles: ["#07271c", "#0a4630", "#0e6a45"] },
  selten: { glow: "#2b7bff", tube: "#cfe2ff", wall: "#040d24", tiles: ["#081c48", "#0e3182", "#1649bd"] },
  episch: { glow: "#b03bff", tube: "#f0d3ff", wall: "#13031f", tiles: ["#260944", "#481079", "#6d17b0"], second: "#ff2fa0" },
  legendaer: { glow: "#ff9d00", tube: "#fff0b8", wall: "#1f0800", tiles: ["#5c1a00", "#a83600", "#e06500"], second: "#ff2f6e" },
};

const PANELS = [
  "M28 28H372L286 316L28 364Z",
  "M400 28H602V506L334 556L268 342L312 318Z",
  "M28 392L242 352L340 668L28 688Z",
  "M343 584L602 536V652L369 667Z",
];
/** Helligkeit der Kacheln als Index in Tone.tiles. */
const SHADES = [1, 0, 0, 2];
const BOX = "M28 716L602 680V852H28Z";

/** Strahlen, die sich nur auf der großen legendären Karte drehen (Klasse "rays"). */
const RAYS = `<g class="rays" style="transform-origin:${CX}px ${CY}px">${focusLines(26, 40, "#ffb300", 31)}${focusLines(18, 60, "#fff0a8", 8)}</g>`;

/** Inhalt der vier Kacheln je Rarität. */
const MOTIFS: Record<Rarity, string[]> = {
  gewoehnlich: [halftone("#3a3b4d", "top", 10), "", halftone("#3a3b4d", "bottom", 10), ""],
  ungewoehnlich: [slashes("#16c26a", 11), halftone("#0e6a45", "top", 12), slashes("#0e6a45", 77), halftone("#16c26a", "bottom", 12)],
  selten: [focusLines(64, 220, "#cfe2ff", 5), focusLines(64, 240, "#2b7bff", 8), halftone("#2b7bff", "bottom", 13), focusLines(60, 210, "#cfe2ff", 12)],
  episch: [focusLines(80, 200, "#ff2fa0", 9), focusLines(80, 210, "#f0d3ff", 4), focusLines(80, 200, "#b03bff", 13), halftone("#ff2fa0", "bottom", 15)],
  legendaer: [RAYS, RAYS, RAYS, RAYS],
};

/** Röhre aus übereinanderliegenden Strichen. Ein echter Weichzeichner wäre auf Handys zu langsam. */
export function tube(path: string, glow: string, core: string, width: number): string {
  const layer = (w: number, color: string, opacity: number) =>
    `<path d="${path}" fill="none" stroke="${color}" stroke-width="${n(w)}" stroke-opacity="${opacity}" stroke-linejoin="round"/>`;
  return layer(width * 4.5, glow, 0.14) + layer(width * 3, glow, 0.24) + layer(width * 1.9, glow, 0.6) + layer(width, core, 1);
}

/** Neonschrift. outline zieht einen dunklen Rand, damit sie auch über der Dose lesbar bleibt. */
export function neonText(value: string, x: number, y: number, size: number, tone: Tone, extra = "", outline = 0): string {
  const layer = (fill: string, stroke: string, w: number, opacity: number) =>
    `<text x="${x}" y="${y}" class="card-neon" font-size="${n(size)}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-opacity="${opacity}" stroke-linejoin="round" ${extra}>${esc(value)}</text>`;
  return (
    (outline ? layer(tone.wall, tone.wall, outline, 1) : "") +
    layer("none", tone.glow, 18, 0.22) + layer("none", tone.glow, 8, 0.6) + layer(tone.tube, "none", 0, 0)
  );
}

let counter = 0;

export function cardSvg(card: Card, variety: Variety | undefined, photo: string | null): string {
  const id = `card${++counter}`;
  const { rarity } = card;
  const tone = TONE[rarity];
  const name = variety?.name ?? card.varietyId;
  const number = card.number === null ? t.tradeUp : `#${card.number}`;
  const label = `${name}, ${t.rarity[rarity]}, ${number}`;
  const width = rarity === "gewoehnlich" ? 4 : 7;
  const tiles = PANELS.map(
    (path, i) =>
      `<clipPath id="${id}-${i}"><path d="${path}"/></clipPath><g clip-path="url(#${id}-${i})">` +
      `<path d="${path}" fill="${tone.tiles[SHADES[i]!]}"/>${MOTIFS[rarity][i]}</g>`,
  ).join("");
  const frames = PANELS.map((path, i) =>
    tone.second && i % 2 ? tube(path, tone.second, "#ffd6e6", width) : tube(path, tone.glow, tone.tube, width),
  ).join("");
  return (
    `<svg class="card-face" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">` +
    `<clipPath id="${id}"><rect width="${W}" height="${H}" rx="32"/></clipPath><g clip-path="url(#${id})">` +
    `<rect width="${W}" height="${H}" fill="${tone.wall}"/>` +
    tiles + frames +
    canSticker(photo, variety?.color ?? "#9aa3b2") +
    (rarity === "legendaer" ? sparkles(16, 42) : "") +
    neonText(number, 572, 106, card.number === null ? 40 : 54, tone, 'text-anchor="end"', 34) +
    `<path d="${BOX}" fill="${tone.wall}"/>` + tube(BOX, tone.glow, tone.tube, width) +
    neonText(name, 56, 780, Math.min(66, 510 / (name.length * 0.53)), tone) +
    `<text x="56" y="828" class="card-meta" fill="#fff">${t.rarity[rarity]}</text>` +
    `<text x="574" y="828" class="card-meta" text-anchor="end" fill="#fff">${formatDate(card.date)}</text>` +
    (card.number === 1 ? firstOwnerSticker() : "") +
    "</g></svg>"
  );
}

function firstOwnerSticker(): string {
  const points = Array.from({ length: 28 }, (_, i) => {
    const angle = (i / 28) * Math.PI * 2;
    const radius = i % 2 ? 66 : 78;
    return `${n(Math.cos(angle) * radius)},${n(Math.sin(angle) * radius)}`;
  }).join(" ");
  return (
    `<g transform="translate(112 122) rotate(-12)"><polygon points="${points}" fill="#ff3d57" stroke="#fff" stroke-width="10" stroke-linejoin="round"/>` +
    `<text class="card-stamp" text-anchor="middle" y="-3" fill="#fff">First</text><text class="card-stamp" text-anchor="middle" y="25" fill="#fff">Owner</text></g>`
  );
}

export const formatDate = (time: number): string =>
  new Date(time).toLocaleDateString("de-DE", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin",
  });

/** Dose als Album-Symbol. Pro entdeckter Rarität füllt sie sich von unten um 20 %. */
export function canIcon(variety: Variety, discovered: number): string {
  const id = `fill${++counter}`;
  const height = (CAN.height * discovered) / RARITIES.length;
  return (
    `<svg viewBox="-30 -30 ${CAN.width + 60} ${CAN.height + 60}" aria-hidden="true">` +
    `<clipPath id="${id}"><rect x="-30" y="${CAN.height - height}" width="${CAN.width + 60}" height="${height + 30}"/></clipPath>` +
    `<path d="${CAN_PATH}" class="can-empty"/>` +
    `<g clip-path="url(#${id})">${placeholderCan(variety.color)}</g>` +
    `<path d="${CAN_PATH}" class="can-outline"/></svg>`
  );
}
