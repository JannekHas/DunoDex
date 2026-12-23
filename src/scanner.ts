import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import { DoubleCheck, normalizeBarcode } from "./barcode";

const MAX_SIDE = 1280;
const PAUSE_MS = 80;

// Die Datei kommt vom eigenen Server, nicht von einem fremden CDN.
export async function prepareScanner(): Promise<void> {
  await prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith(".wasm") ? wasmUrl : prefix + path,
    },
    fireImmediately: true,
  });
}

/** Sucht im laufenden Kamerabild, bis ein Barcode sicher erkannt oder abgebrochen wurde. */
export async function scanUntilFound(
  video: HTMLVideoElement,
  signal: AbortSignal,
): Promise<string | null> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const check = new DoubleCheck();

  while (!signal.aborted) {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
      const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.round(video.videoWidth * scale);
      const height = Math.round(video.videoHeight * scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.drawImage(video, 0, 0, width, height);
      const [result] = await readBarcodes(ctx.getImageData(0, 0, width, height), {
        formats: ["EAN13", "EAN8", "UPCA", "UPCE"],
        tryHarder: true,
        tryRotate: true,
        maxNumberOfSymbols: 1,
      });
      if (signal.aborted) return null;
      const code = result?.isValid ? normalizeBarcode(result.text) : null;
      if (code && check.add(code)) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  return null;
}
