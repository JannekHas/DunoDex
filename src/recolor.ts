/**
 * Der Dark Mode von Samsung Internet färbt jede Seite um, egal was sie über ihre Farben angibt.
 * Nur Canvas bleibt unberührt. Färbt der Browser um, zeichnet faithful.ts die Farben deshalb selbst.
 */

/** Zeichnet ein weißes SVG und liest es zurück. Samsung liefert dann Grau statt Weiß. */
async function browserRecolors(): Promise<boolean> {
  const image = new Image();
  const white = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><path d="M0 0H8V8H0Z" fill="#fff"/></svg>';
  image.src = `data:image/svg+xml,${encodeURIComponent(white)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(4, 4, 1, 1).data[0]! < 230;
}

/** Prüft beim Start und bei jeder Rückkehr in die App, denn der Dark Mode kann zwischendurch wechseln. */
export function keepColors(isBusy: () => boolean): void {
  let active = false;
  const check = async () => {
    const needed = await browserRecolors();
    if (needed && !active) {
      active = true;
      (await import("./faithful")).start();
    } else if (!needed && active && !isBusy()) location.reload();
  };
  const run = () => void check().catch(() => {});
  run();
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && run());
}

/** Berechnete Farben kommen als rgb(), rgba() oder color(srgb …). Liefert 0 bis 255 und Deckkraft. */
export function parseColor(text: string): [number, number, number, number] {
  const values = (text.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number);
  const [r = 0, g = 0, b = 0, a = 1] = values;
  return text.startsWith("color(") ? [r * 255, g * 255, b * 255, a] : [r, g, b, a];
}
export const rgba = ([r, g, b, a]: number[]) => `rgb(${r!.toFixed(1)} ${g!.toFixed(1)} ${b!.toFixed(1)} / ${a})`;

/**
 * Samsung kehrt die Helligkeit von Schrift um, wenn sie unter 85 % liegt: neu = 0,29 + 0,71 · (1 − alt).
 * Gibt die Farbe zurück, die danach wieder wie gewünscht aussieht.
 */
export function textColor(wanted: string): string {
  const [r, g, b, a] = parseColor(wanted);
  const light = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (light >= 0.85) return wanted;
  const shift = (1 - (light - 0.29) / 0.71 - light) * 255;
  return rgba([...[r, g, b].map((value) => Math.min(255, Math.max(0, value + shift))), a]);
}
