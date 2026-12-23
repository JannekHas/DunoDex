/** Karte als Bild teilen. Das Bild entsteht auf dem Gerät und läuft nie über den DunoDex-Server. */
import type { Card, Variety } from "../shared/types";
import { cardSvg } from "./card";
import { svg } from "./dom";
import { photoUrl } from "./photos";
import { t } from "./texts";

const WIDTH = 1080;
const HEIGHT = 1420;
/** Größe einer Karte in cardSvg. */
const CARD = { width: 630, height: 880, scale: 1.36 };

async function drawCard(card: Card, variety: Variety | undefined): Promise<Blob> {
  const [{ compile }, photo] = await Promise.all([import("./svg-canvas"), photoUrl(card.id)]);
  await Promise.all(
    ['54px "Tilt Neon"', '27px "Dela Gothic One"', '800 28px "M PLUS Rounded 1c"'].map((font) => document.fonts.load(font)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;

  // Zum Lesen der Farben und Schriften muss die Karte kurz auf der Seite stehen.
  const source = svg(cardSvg(card, variety, photo));
  source.style.cssText = "position:fixed;left:-9999px;top:0;width:315px;height:440px";
  document.body.append(source);
  const face = await new Promise<ReturnType<typeof compile>>((resolve, reject) => {
    const picture = compile(source, false, () => resolve(picture));
    if (photo) setTimeout(() => reject(new Error(t.errors.photo)), 5000);
    else resolve(picture);
  }).finally(() => source.remove());

  ctx.fillStyle = "#120d1c";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const light = ctx.createRadialGradient(WIDTH * 0.8, 0, 0, WIDTH * 0.8, 0, HEIGHT);
  light.addColorStop(0, "#43228a");
  light.addColorStop(1, "#43228a00");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const [width, height] = [CARD.width * CARD.scale, CARD.height * CARD.scale];
  const frame = new Path2D();
  frame.roundRect((WIDTH - width) / 2, (HEIGHT - height) / 2, width, height, 32 * CARD.scale);
  ctx.save();
  Object.assign(ctx, { shadowColor: "rgb(0 0 0 / 0.7)", shadowBlur: 50, shadowOffsetY: 20 });
  ctx.fill(frame);
  ctx.restore();
  ctx.translate((WIDTH - width) / 2, (HEIGHT - height) / 2);
  ctx.scale(CARD.scale, CARD.scale);
  face(ctx, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t.errors.photo))), "image/png"),
  );
}

/** Öffnet das Teilen-Menü. Wo es das nicht gibt, wird das Bild heruntergeladen. Liefert dann true. */
export async function shareCard(card: Card, variety: Variety | undefined): Promise<boolean> {
  const name = `${variety?.name ?? "Karte"} ${card.number ?? t.tradeUp}.png`;
  const file = new File([await drawCard(card, variety)], name, { type: "image/png" });
  // Der Link steht im Text, damit WhatsApp und Co. alles als Bildunterschrift übernehmen.
  const text = t.shareText(variety?.name ?? "", t.rarity[card.rarity], card.number, location.origin);
  if (navigator.canShare?.({ files: [file], text })) {
    try {
      await navigator.share({ files: [file], text });
      return false;
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return false; // selbst abgebrochen
    }
  }
  const url = URL.createObjectURL(file);
  const save = document.createElement("a");
  save.href = url;
  save.download = name;
  save.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
