export interface Size {
  width: number;
  height: number;
}
export interface Rect extends Size {
  x: number;
  y: number;
}

/** Umriss einer 500-ml-Dose. Schleier und Ausschnitt benutzen dieselbe Form. */
export const CAN: Size = { width: 660, height: 1680 };
export const CAN_PATH =
  "M75 40 Q330 0 585 40 L585 75 Q650 130 660 215 L660 1540 Q650 1610 590 1650 " +
  "Q330 1700 70 1650 Q10 1610 0 1540 L0 215 Q10 130 75 75 Z";

const MAX_PHOTO_HEIGHT = 1200;

/** Größte Dosenform, die mit Rand mittig in die Fläche passt. */
export function canRect(view: Size): Rect {
  const height = Math.min(view.height * 0.9, (view.width * 0.8 * CAN.height) / CAN.width);
  const width = (height * CAN.width) / CAN.height;
  return { x: (view.width - width) / 2, y: (view.height - height) / 2, width, height };
}

/** Rechnet eine Bildschirmfläche in Videopixel um (Video füllt die Fläche wie "object-fit: cover"). */
export function viewToVideo(rect: Rect, view: Size, video: Size): Rect {
  const scale = Math.max(view.width / video.width, view.height / video.height);
  const offsetX = (video.width * scale - view.width) / 2;
  const offsetY = (video.height * scale - view.height) / 2;
  return {
    x: (rect.x + offsetX) / scale,
    y: (rect.y + offsetY) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  };
}

/** Schneidet die Dose entlang der Schablone aus. Außerhalb der Form ist das Bild durchsichtig. */
export function cutOut(video: HTMLVideoElement, view: Size): Promise<Blob> {
  const source = viewToVideo(canRect(view), view, {
    width: video.videoWidth,
    height: video.videoHeight,
  });
  const canvas = document.createElement("canvas");
  canvas.height = Math.round(Math.min(MAX_PHOTO_HEIGHT, source.height));
  canvas.width = Math.round((canvas.height * CAN.width) / CAN.height);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(canvas.width / CAN.width, canvas.height / CAN.height);
  ctx.clip(new Path2D(CAN_PATH));
  ctx.drawImage(
    video,
    source.x, source.y, source.width, source.height,
    0, 0, CAN.width, CAN.height,
  );
  // Browser ohne WebP-Ausgabe (Safari) liefern hier automatisch PNG.
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob"))), "image/webp", 0.88),
  );
}
