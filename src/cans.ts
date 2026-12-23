/**
 * Gezeichnete Dosen für alle Sorten. Farben und Aufbau erinnern an die echten Dosen,
 * die Motive sind eigene: bewusst ohne Logo, Schriftzug oder nachgezeichnetes Dosendesign.
 */
import { CAN_PATH } from "./template";

type Pattern = "glatt" | "glut" | "tarn" | "ranken" | "streifen" | "punkte" | "wellen";
/** Grundton, Zweitfarbe, Motiv, Muster und wahlweise eine eigene Farbe fürs Muster. */
type Design = [base: string, accent: string, motif: string, pattern: Pattern, extra?: string];

const K = "#17181c";
export const CAN_DESIGNS: Record<string, Design> = {
  original: [K, "#8fd62e", "blitz", "glatt"], "zero-sugar": [K, "#b4e61d", "ring", "glatt"], "absolutely-zero": [K, "#1fb0f5", "flocke", "glatt"],
  "lando-norris": ["#d9e021", "#17181c", "flagge", "ranken", K], "vr46-zero": ["#6f8cdc", "#f4e02a", "flagge", "streifen"], "the-doctor": ["#f8d30f", "#2257c4", "kreuz", "streifen", "#f07a1c"],
  "top-speed": ["#35307a", "#f2d928", "flagge", "streifen", "#19b0b8"], "lewis-hamilton-zero": ["#5b3fc0", "#f2f2f7", "flagge", "streifen"], "lewis-hamilton": ["#c8232c", "#f6d32d", "flagge", "streifen"],
  assault: [K, "#e3202f", "stern", "tarn", "#57584a"], nitro: [K, "#b9e31c", "blasen", "glut"], "nitro-cosmic-peach": [K, "#ff8a2b", "planet", "glut"], mule: [K, "#d98a52", "becher", "ranken"],
  "ultra-white": ["#eef1f4", "#aab4c0", "zitrus", "ranken", "#b9c2cc"], "ultra-fantasy-ruby": ["#d63a97", "#6fd6ee", "zitrus", "ranken"], "ultra-strawberry-dreams": ["#f1afc8", "#e23a63", "erdbeere", "ranken"], "ultra-peachy-keen": ["#f4a78f", "#fff0dc", "pfirsich", "ranken"],
  "ultra-fiesta": ["#138c94", "#ffa52e", "mango", "ranken"], "ultra-paradise": ["#69bb33", "#eaf7c9", "palme", "ranken"], "ultra-rosa": ["#dd5080", "#ffd9e6", "bluete", "ranken"], "ultra-gold": ["#cfa02c", "#fff2bd", "ananas", "ranken"], "ultra-watermelon": ["#e4484e", "#7ed08a", "melone", "ranken"],
  "ultra-violet": ["#8655cf", "#e2d0ff", "beeren", "ranken"], "ultra-red": ["#cf2a40", "#ffd3d3", "beeren", "ranken"], "ultra-sunrise": ["#f28427", "#fff0c4", "zitrus", "ranken"], "ultra-citron": ["#e8d12c", "#fffbd6", "zitrus", "ranken"], "ultra-blue": ["#4f8bcb", "#e0f1ff", "flocke", "ranken"], "ultra-black": ["#2b2529", "#d8465e", "kirsche", "ranken"],
  "mango-loco": ["#1da5e6", "#ffad1f", "mango", "punkte", "#ef4e8a"], "viking-berry": ["#eef3f8", "#d23a86", "beeren", "wellen", "#4aa9e0"], "rio-punch": ["#f4d21c", "#12954f", "palme", "wellen", "#12954f"], "aussie-lemonade": ["#5fb9b0", "#ffd23d", "zitrus", "wellen", "#f5823a"],
  "pipeline-punch": ["#f0678c", "#ffd7de", "welle", "wellen"], "bad-apple": ["#1d1719", "#d3202e", "apfel", "glut"], "pacific-punch": ["#dcc6a3", "#d2303a", "welle", "wellen", "#2f7f95"], monarch: ["#f3917b", "#ffd24a", "falter", "punkte", "#5b2a4d"], "mixxd-punch": ["#ab1277", "#ff9bd6", "beeren", "punkte"], khaotic: ["#f7a11b", "#139a9c", "zitrus", "punkte", "#e2432e"], ripper: ["#f6c522", "#e2432e", "ananas", "punkte"],
  "rehab-lemonade": ["#e6cf3f", "#8a4b1f", "zitrus", "wellen"], "rehab-peach": ["#f2a04c", "#8a3b1f", "pfirsich", "wellen"], "rehab-wild-berry": ["#d9407a", "#ffe0ec", "beeren", "wellen"], "rehab-green-tea": ["#4ba657", "#e9f7c8", "blatt", "wellen"],
  "reserve-watermelon": [K, "#ee3f5e", "melone", "glatt"], "reserve-white-pineapple": [K, "#f3e27a", "ananas", "glatt"], "reserve-orange-dreamsicle": [K, "#ff9434", "zitrus", "glatt"],
  "espresso-milk": ["#5a2a1e", "#f3e3cf", "bohne", "wellen"], "espresso-vanilla": ["#2f6f92", "#f5e6b8", "bohne", "wellen"], "espresso-salted-caramel": ["#a86a24", "#fbe5bd", "bohne", "wellen"],
};

/** Schnitze einer Zitrusscheibe. */
const wedges = (count: number, radius: number): string => {
  const point = (angle: number, r: number) => `${(Math.cos(angle) * r).toFixed(0)} ${(Math.sin(angle) * r).toFixed(0)}`;
  return Array.from({ length: count }, (_, i) => {
    const from = (i / count) * Math.PI * 2;
    const to = ((i + 1) / count) * Math.PI * 2;
    const middle = (from + to) / 2;
    return `M${point(middle, 24)}L${point(from + 0.12, radius)}Q${point(middle, radius * 1.14)} ${point(to - 0.12, radius)}Z`;
  }).join("");
};

/** a ist die Motivfarbe, b der Grundton für Aussparungen. Alle Motive liegen um den Nullpunkt. */
export const MOTIFS: Record<string, (a: string, b: string) => string> = {
  blitz: (a) => `<path d="M50-190L-115 34H-12L-48 190L115-44H12Z" fill="${a}"/>`,
  ring: (a) => `<ellipse rx="100" ry="138" fill="none" stroke="${a}" stroke-width="54"/>`,
  flocke: (a) => [0, 60, 120].map((r) => `<path transform="rotate(${r})" d="M0-168V168M-52-150L0-98L52-150M-52 150L0 98L52 150" fill="none" stroke="${a}" stroke-width="27" stroke-linecap="round" stroke-linejoin="round"/>`).join(""),
  flagge: (a) => `<g transform="skewY(-12)" fill="${a}">${[0, 1, 2, 3].flatMap((y) => [0, 1, 2, 3].filter((x) => (x + y) % 2 === 0).map((x) => `<path d="M${-160 + x * 80} ${-160 + y * 80}h80v80h-80z"/>`)).join("")}</g>`,
  kreuz: (a) => `<path d="M-50-155h100v105h105v100h-105v105h-100v-105h-105v-100h105z" fill="${a}" stroke="${a}" stroke-width="24" stroke-linejoin="round"/>`,
  stern: (a) => `<path d="M0-172L46-56L170-52L74 26L106 146L0 78L-106 146L-74 26L-170-52L-46-56Z" fill="${a}" stroke="${a}" stroke-width="14" stroke-linejoin="round"/>`,
  blasen: (a) => `<g fill="${a}"><circle cx="-46" cy="66" r="92"/><circle cx="82" cy="-34" r="60"/><circle cx="-46" cy="-94" r="42"/><circle cx="60" cy="-146" r="26"/></g><path d="M-104 62a58 58 0 0 1 40-54" stroke="#fff" stroke-width="16" stroke-linecap="round" fill="none" opacity=".75"/>`,
  planet: (a, b) => `<circle r="108" fill="${a}"/><path d="M-60-52a80 80 0 0 1 48-32" stroke="#fff" stroke-width="17" stroke-linecap="round" fill="none" opacity=".75"/><g transform="rotate(-20)"><path d="M-104-20C-250 34-130 62 0 58S250 26 104-22" fill="none" stroke="${b}" stroke-width="44"/><path d="M-104-20C-250 34-130 62 0 58S250 26 104-22" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round"/></g>`,
  becher: (a, b) => `<path d="M-120-100H90V110Q90 150 50 150H-80Q-120 150-120 110Z" fill="${a}"/><path d="M90-50h30q46 0 46 46v30q0 46-46 46H90" fill="none" stroke="${a}" stroke-width="30"/><path d="M-66-56V100M-14-56V100M38-56V100" stroke="${b}" stroke-width="18" stroke-linecap="round"/>`,
  zitrus: (a, b) => `<circle r="158" fill="${a}"/><circle r="130" fill="${b}"/><path d="${wedges(8, 114)}" fill="${a}"/>`,
  erdbeere: (a) => `<path d="M0 172C-90 120-150 20-126-54C-104-112-40-104 0-78C40-104 104-112 126-54C150 20 90 120 0 172Z" fill="${a}"/><path d="M0-66L-88-128L-28-124L0-182L28-124L88-128Z" fill="#3f9d4d" stroke="#3f9d4d" stroke-width="12" stroke-linejoin="round"/><path d="M-62-14v14M0 4v14M62-14v14M-34 60v14M34 60v14M0 112v12" stroke="#fff" stroke-width="15" stroke-linecap="round"/>`,
  pfirsich: (a, b) => `<path d="M0-84C-60-142-160-96-158 14C-156 104-70 158 0 158S156 104 158 14C160-96 60-142 0-84Z" fill="${a}"/><path d="M0-84C46-20 46 60 6 116" fill="none" stroke="${b}" stroke-width="17" stroke-linecap="round"/><path d="M4-92Q30-184 130-170Q112-90 4-92Z" fill="#4da65a"/>`,
  mango: (a) => `<g transform="rotate(-28)"><path d="M-160 20C-160-70-70-120 20-112C120-104 176-40 160 30C142 108 50 128-30 118C-110 108-160 84-160 20Z" fill="${a}"/><path d="M-110 10C-100-36-60-62-10-66" fill="none" stroke="#fff" stroke-width="19" stroke-linecap="round" opacity=".7"/></g><path d="M86-116Q90-196 176-190Q172-108 86-116Z" fill="#4db36a"/>`,
  palme: (a) => `<path d="M-26 172Q14 50 4-60" fill="none" stroke="${a}" stroke-width="32" stroke-linecap="round"/>${[-62, -14, 34, 82, -110].map((r) => `<path transform="translate(4 -64) rotate(${r - 90 + 76})" d="M0 0Q76-66 172 4Q84-10 0 0Z" fill="${a}" stroke="${a}" stroke-width="10" stroke-linejoin="round"/>`).join("")}`,
  bluete: (a, b) => `${[0, 72, 144, 216, 288].map((r) => `<path transform="rotate(${r})" d="M0-18C-86-70-66-172 0-150C66-172 86-70 0-18Z" fill="${a}"/>`).join("")}<circle r="36" fill="${b}"/><circle r="19" fill="${a}"/>`,
  ananas: (a, b) => `<ellipse cy="50" rx="98" ry="126" fill="${a}"/><path d="M-80-14L58 150M-92 60L10 172M-40-62L92 90M80-14L-58 150M92 60L-10 172M40-62L-92 90" stroke="${b}" stroke-width="11"/><path d="M0-70L-78-140L-30-134L-26-190L0-146L26-190L30-134L78-140Z" fill="#4da65a" stroke="#4da65a" stroke-width="10" stroke-linejoin="round"/>`,
  melone: (a, b) => `<g transform="rotate(-14) translate(0 -56)"><path d="M-176 0A176 176 0 0 0 176 0Z" fill="#3f9d4d"/><path d="M-146 0A146 146 0 0 0 146 0Z" fill="#f4ffe6"/><path d="M-126 0A126 126 0 0 0 126 0Z" fill="${b === K ? a : "#ff7a80"}"/><path d="M-62 28v18M0 28v18M62 28v18M-32 72v16M32 72v16" stroke="#2a1518" stroke-width="16" stroke-linecap="round"/></g>`,
  beeren: (a, b) => `<g fill="${a}" stroke="${b}" stroke-width="13"><circle cx="-66" cy="-44" r="66"/><circle cx="66" cy="-44" r="66"/><circle cx="0" cy="64" r="72"/></g><path d="M-94-54a34 34 0 0 1 24-24M38-54a34 34 0 0 1 24-24M-34 54a36 36 0 0 1 26-28" stroke="#fff" stroke-width="13" stroke-linecap="round" fill="none" opacity=".8"/><path d="M4-108Q14-184 96-180Q88-104 4-108Z" fill="#4da65a"/>`,
  kirsche: (a) => `<path d="M-66 60Q-40-90 70-164Q56-60 78 40" fill="none" stroke="#4da65a" stroke-width="19" stroke-linecap="round"/><circle cx="-72" cy="84" r="74" fill="${a}"/><circle cx="82" cy="72" r="74" fill="${a}"/><path d="M-108 72a40 40 0 0 1 26-28M46 60a40 40 0 0 1 26-28" stroke="#fff" stroke-width="15" stroke-linecap="round" fill="none" opacity=".75"/>`,
  welle: (a, b) => `<path d="M-170 130C-150-40-60-150 50-146C130-142 164-70 130-20C108 12 58 6 56-34C10 20 40 110 170 130Z" fill="${a}"/><path d="M-116 100C-92-10-40-76 24-92" fill="none" stroke="${b}" stroke-width="17" stroke-linecap="round" opacity=".7"/>`,
  apfel: (a) => `<path d="M0-76C-50-122-156-94-152 20C-148 112-76 172-34 160Q0 148 34 160C76 172 148 112 152 20C156-94 50-122 0-76Z" fill="${a}"/><path d="M0-76Q-4-128 22-168" stroke="#7b4a2a" stroke-width="19" stroke-linecap="round"/><path d="M14-104Q46-170 124-150Q96-86 14-104Z" fill="#4da65a"/><path d="M-108 14a80 80 0 0 1 40-62" stroke="#fff" stroke-width="19" stroke-linecap="round" fill="none" opacity=".7"/>`,
  falter: (a, b) => `${[1, -1].map((s) => `<g transform="scale(${s} 1)"><path d="M8-20C40-150 176-160 172-70C168-2 90 14 10 6ZM10 10C90 14 140 60 112 116C84 164 20 110 8 40Z" fill="${a}"/><circle cx="116" cy="-78" r="24" fill="${b}"/><circle cx="76" cy="84" r="18" fill="${b}"/></g>`).join("")}<path d="M0-70V110" stroke="#5b2a4d" stroke-width="24" stroke-linecap="round"/>`,
  blatt: (a, b) => `<path d="M-130 150C-170-60 0-170 150-150C170 30 50 170-130 150Z" fill="${a}"/><path d="M-120 140Q-30 10 86-86" stroke="${b}" stroke-width="17" stroke-linecap="round" fill="none"/>`,
  bohne: (a, b) => `<g transform="rotate(28)"><ellipse rx="112" ry="160" fill="${a}"/><path d="M10-150C-60-60 60 40-10 150" fill="none" stroke="${b}" stroke-width="25"/></g>`,
};

/** Feste Zufallszahlen, damit jede Dose immer gleich aussieht. */
function seeded(seed: number): () => number {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

function patternSvg(pattern: Pattern, color: string, dark: boolean, id: string): string {
  const random = seeded(77);
  let path = "";
  switch (pattern) {
    case "glatt":
      return "";
    case "glut":
      return (
        `<radialGradient id="${id}g" cx=".5" cy=".48" r=".62" gradientTransform="translate(0 .1) scale(1 .8)"><stop offset="0" stop-color="${color}" stop-opacity=".75"/>` +
        `<stop offset=".55" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>` +
        `<rect width="660" height="1680" fill="url(#${id}g)"/>`
      );
    case "tarn":
      for (let i = 0; i < 26; i++) {
        const a = 60 + random() * 70;
        path +=
          `<path d="M${((i * 257) % 760) - 90} ${190 + i * 55}q${a} ${-a * 0.7} ${a * 1.5} 0t${a * 0.5} ${a}q${-a} ${a * 0.4} ${-a * 1.3} ${-a * 0.2}t${-a * 0.7} ${-a * 0.8}z" ` +
          `fill="${i % 3 ? color : "#8d8463"}"/>`;
      }
      return `<g opacity=".85">${path}</g>`;
    case "ranken":
      for (let i = 0; i < 20; i++) {
        const x = ((i % 4) * 190 + random() * 60 - 20).toFixed(0);
        const y = (230 + Math.floor(i / 4) * 270 + random() * 90).toFixed(0);
        const s = random() > 0.5 ? 1 : -1;
        path += `M${x} ${y}c${70 * s}-90 ${150 * s} 0 ${90 * s} 60s${-90 * s} 0 ${-50 * s}-40M${x} ${y}c${-40 * s} 70 ${20 * s} 130 ${70 * s} 130`;
      }
      return `<path d="${path}" fill="none" stroke="${color}" stroke-width="13" stroke-linecap="round" opacity="${dark ? 0.4 : 0.55}"/>`;
    case "streifen":
      return `<path d="M-20 1250L680 930V1010L-20 1330ZM-20 1370L680 1050V1080L-20 1400Z" fill="${color}" opacity=".9"/>`;
    case "punkte":
      for (let i = 0; i < 46; i++) path += `<circle cx="${(i * 283) % 660}" cy="${210 + i * 30}" r="${(9 + random() * 30).toFixed(0)}"/>`;
      return `<g fill="${color}" opacity=".62">${path}</g>`;
    case "wellen":
      return (
        `<g fill="${color}" opacity=".8"><path d="M0 1190q110-90 220 0t220 0t220 0V1700H0Z" opacity=".55"/>` +
        `<path d="M0 1310q110-80 220 0t220 0t220 0V1700H0Z"/></g>`
      );
  }
}

const stops = (list: [offset: number, color: string, opacity?: number][]) =>
  list.map(([offset, color, opacity = 1]) => `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`).join("");
/** Licht und Schatten auf dem Blech. */
const SHADE = stops([
  [0, "#000", 0.5], [0.1, "#000", 0.1], [0.17, "#fff", 0.12], [0.25, "#fff", 0.42], [0.33, "#fff", 0.06],
  [0.62, "#000", 0], [0.88, "#000", 0.34], [0.96, "#000", 0.5], [1, "#fff", 0.12],
]);
const METAL = stops([[0, "#6f7782"], [0.25, "#fbfcfd"], [0.5, "#a7afb9"], [0.72, "#e6eaee"], [1, "#5d646e"]]);

let counter = 0;

/** Dose als SVG-Inhalt in den Maßen von CAN. Neue Sorten ohne eigenes Design bekommen ihre Sortenfarbe. */
export function canSvg(varietyId: string, color = "#8e96a6"): string {
  const [base, accent, motif, pattern, extra] = CAN_DESIGNS[varietyId] ?? [color, "#ffffff", "ring", "glatt"];
  const id = `can${++counter}`;
  const dark = parseInt(base.slice(1, 3), 16) < 90;
  const patternColor =
    extra ?? (pattern === "ranken" ? (dark ? accent : "#ffffff") : pattern === "wellen" || pattern === "punkte" ? "#ffffff" : accent);
  return (
    `<clipPath id="${id}c"><path d="${CAN_PATH}"/></clipPath>` +
    `<linearGradient id="${id}s">${SHADE}</linearGradient><linearGradient id="${id}m">${METAL}</linearGradient>` +
    `<path d="M262 22Q330-26 398 22Z" fill="${dark ? accent : "#c3cad2"}"/>` +
    `<g clip-path="url(#${id}c)"><rect width="660" height="1680" fill="${base}"/>${patternSvg(pattern, patternColor, dark, id)}` +
    `<path d="M0 236Q330 292 660 236V262Q330 318 0 262ZM0 1440Q330 1500 660 1440V1476Q330 1536 0 1476Z" fill="${accent}"/>` +
    `<g transform="translate(330 ${pattern === "streifen" ? 690 : 800}) scale(1.42)">${MOTIFS[motif]!(accent, base)}</g>` +
    `<rect width="660" height="1680" fill="url(#${id}s)"/>` +
    `<path d="M0 215Q330 268 660 215L640 160Q330 200 20 160Z" opacity=".16"/>` +
    `<path d="M40 0H620V84Q330 122 40 84ZM0 1590Q330 1650 660 1590V1700H0Z" fill="url(#${id}m)"/>` +
    `<path d="M40 84Q330 122 620 84M0 1590Q330 1650 660 1590" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="9"/></g>`
  );
}
