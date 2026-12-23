/** Kamerafläche mit zwei Aufgaben: Barcode suchen und Dose in der Schablone fotografieren. */
import { CameraError, closeCamera, openCamera } from "./camera";
import { button, el, svg } from "./dom";
import { prepareScanner, scanUntilFound } from "./scanner";
import { CAN, CAN_PATH, canRect, cutOut } from "./template";
import { t } from "./texts";

export class Viewfinder {
  private readonly video = el("video");
  private readonly overlay = el("div", "overlay");
  private readonly stage = el("div", "stage", this.video, this.overlay);
  readonly panel = el("div", "panel");
  readonly element = el("section", "camera", this.stage, this.panel);
  private readonly closing = new AbortController();
  private stream: MediaStream | null = null;
  private previewUrl = "";

  private readonly onCancel: () => void;

  constructor(onCancel: () => void) {
    this.onCancel = onCancel;
    this.video.playsInline = true;
    this.video.muted = true;
    this.setPanel(el("p", "hint", t.cameraStarting), this.cancelButton());
    const { signal } = this.closing;
    window.addEventListener("resize", () => this.drawTemplate(), { signal });
    // Nach einem App-Wechsel beendet das Handy die Kamera oft. Dann neu starten.
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden || !this.stream) return;
        if (this.stream.getVideoTracks().some((track) => track.readyState === "ended")) void this.start();
        else void this.video.play().catch(() => {});
      },
      { signal },
    );
  }

  get closed(): boolean {
    return this.closing.signal.aborted;
  }

  close(): void {
    this.closing.abort();
    closeCamera(this.stream);
    this.dropPreview();
  }

  setPanel(...children: Node[]): void {
    this.panel.replaceChildren(...children);
  }

  cancelButton(): HTMLButtonElement {
    return button(t.cancel, "quiet", this.onCancel);
  }

  /** Startet die Kamera. Bei Problemen kann der Nutzer es erneut versuchen. */
  async start(): Promise<void> {
    for (;;) {
      try {
        const opened = await openCamera();
        if (this.closed) return closeCamera(opened);
        closeCamera(this.stream);
        this.stream = opened;
        this.video.srcObject = opened;
        await this.video.play();
        return;
      } catch (error) {
        if (this.closed) return;
        await this.offerRetry(t.errors[error instanceof CameraError ? error.problem : "unknown"]);
      }
    }
  }

  /** Liefert den erkannten Barcode oder null, wenn die Kamera geschlossen wurde. */
  async scan(): Promise<string | null> {
    this.overlay.replaceChildren(el("div", "scan-frame"));
    for (;;) {
      this.setPanel(el("p", "hint", t.scanHint), el("p", "tip", t.scanTip), this.cancelButton());
      try {
        await prepareScanner();
        const code = await scanUntilFound(this.video, this.closing.signal);
        if (code) {
          navigator.vibrate?.(60);
          this.overlay.replaceChildren(el("div", "scan-frame found"));
        }
        return code;
      } catch {
        if (this.closed) return null;
        await this.offerRetry(t.errors.scanner);
      }
    }
  }

  /** Liefert das ausgeschnittene Foto, sobald der Nutzer "Passt" tippt. */
  async photo(): Promise<Blob> {
    let hint: string = t.photoHint;
    for (;;) {
      this.dropPreview();
      this.overlay.replaceChildren(el("div", "template"));
      await new Promise<void>((resolve) => {
        const shutter = button("", "shutter", resolve);
        shutter.ariaLabel = t.shutter;
        this.setPanel(el("p", "hint", hint), shutter, this.cancelButton());
        this.drawTemplate();
      });
      let photo: Blob;
      try {
        photo = await cutOut(this.video, {
          width: this.stage.clientWidth,
          height: this.stage.clientHeight,
        });
      } catch {
        hint = t.errors.photo;
        continue;
      }
      hint = t.photoHint;
      if (await this.confirmPhoto(photo)) return photo;
    }
  }

  private confirmPhoto(photo: Blob): Promise<boolean> {
    this.previewUrl = URL.createObjectURL(photo);
    const image = el("img");
    image.src = this.previewUrl;
    image.alt = t.previewAlt;
    this.overlay.replaceChildren(el("div", "preview", image));
    return new Promise((resolve) =>
      this.setPanel(
        el(
          "div",
          "row",
          button(t.retake, "secondary", () => resolve(false)),
          button(t.accept, "primary", () => resolve(true)),
        ),
      ),
    );
  }

  private offerRetry(message: string): Promise<void> {
    return new Promise((resolve) =>
      this.setPanel(
        el("p", "hint", message),
        el(
          "div",
          "row",
          button(t.back, "secondary", this.onCancel),
          button(t.retry, "primary", resolve),
        ),
      ),
    );
  }

  private drawTemplate(): void {
    const holder = this.overlay.querySelector(".template");
    if (!holder) return;
    const { clientWidth: width, clientHeight: height } = this.stage;
    const can = canRect({ width, height });
    const move = `translate(${can.x} ${can.y}) scale(${can.width / CAN.width})`;
    holder.replaceChildren(
      svg(
        `<svg width="${width}" height="${height}" aria-hidden="true">` +
          `<mask id="hole"><rect width="100%" height="100%" fill="#fff"/>` +
          `<path d="${CAN_PATH}" transform="${move}" fill="#000"/></mask>` +
          `<rect width="100%" height="100%" class="veil" mask="url(#hole)"/>` +
          `<path d="${CAN_PATH}" transform="${move}" class="outline"/></svg>`,
      ),
    );
  }

  private dropPreview(): void {
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = "";
  }
}
