import type { ScanInput } from "../../shared/types";
import { OfflineError, submitScan, view } from "../data";
import { button, el, toast } from "../dom";
import { type CanChoice, chooseCan } from "../form";
import { savePhoto } from "../photos";
import { go } from "../router";
import { t } from "../texts";
import { findBarcode } from "../varieties";
import { Viewfinder } from "../viewfinder";

export function scanScreen(root: HTMLElement): () => void {
  let photoPending = false;
  const camera = new Viewfinder(() => {
    if (photoPending) toast(t.photoLater);
    go("home");
  });
  root.append(camera.element);
  void run();
  return () => camera.close();

  async function run(): Promise<void> {
    await camera.start();
    while (!camera.closed) {
      const barcode = await camera.scan();
      if (!barcode) return;
      const scannedAt = Date.now();
      const input = await confirm(barcode, scannedAt);
      if (camera.closed) return;
      if (!input) continue; // neu scannen

      let pack: boolean;
      try {
        ({ pack } = await submitScan(input));
      } catch (error) {
        toast(error instanceof Error && error.message ? error.message : t.errors.save);
        continue;
      }
      if (camera.closed) return;
      if (!pack) {
        toast(input.varietyId ? t.savedNoPack : t.savedCustom);
        return go("home");
      }
      photoPending = true;
      const photo = await camera.photo();
      if (camera.closed) return;
      await savePhoto(input.id, photo).catch(() => toast(t.errors.save));
      return go(`pack/${input.id}`);
    }
  }

  /** "Monster White, 500 ml, richtig?" mit Haken für nicht getrunkene Dosen. */
  function confirm(barcode: string, scannedAt: number): Promise<ScanInput | null> {
    const varieties = view()?.varieties ?? [];
    const match = findBarcode(varieties, barcode);
    return new Promise((resolve) => {
      let choice: CanChoice | null = match
        ? { varietyId: match.variety.id, custom: null, ml: match.ml, day: "", drunk: true }
        : null;
      const drunkBox = el("input");
      drunkBox.type = "checkbox";

      const pick = async () => {
        const picked = await chooseCan({
          title: choice ? t.changeTitle : t.unknownTitle,
          info: choice ? undefined : t.unknownInfo,
          varieties,
          selected: choice?.varietyId ?? undefined,
          ml: choice?.ml,
        });
        if (camera.closed) return;
        if (picked) choice = picked;
        if (choice) show(choice);
        else resolve(null);
      };
      const show = ({ varietyId, custom, ml }: CanChoice) => {
        const name = varieties.find((v) => v.id === varietyId)?.name ?? custom!.name;
        const yes = button(t.yes, "primary", () => {
          yes.disabled = true;
          resolve({
            id: crypto.randomUUID(),
            barcode, varietyId, custom, ml, scannedAt,
            drunk: !drunkBox.checked,
            backfill: false,
          });
        });
        camera.setPanel(
          el("p", "question", t.isRight(name, ml)),
          el("label", "check", drunkBox, t.notDrunk),
          el("div", "row", button(t.rescan, "secondary", () => resolve(null)), yes),
          button(t.otherVariety, "quiet", () => void pick()),
        );
      };
      if (choice) show(choice);
      else void pick();
    });
  }
}

/** Neues Foto für eine vorhandene Karte. */
export function photoScreen(root: HTMLElement, cardId: string): () => void {
  const camera = new Viewfinder(() => history.back());
  root.append(camera.element);
  void (async () => {
    await camera.start();
    if (camera.closed) return;
    const photo = await camera.photo();
    if (camera.closed) return;
    try {
      await savePhoto(cardId, photo);
      toast(t.photoSaved);
    } catch {
      toast(t.errors.save);
    }
    history.back();
  })();
  return () => camera.close();
}

export const messageFor = (error: unknown): string =>
  error instanceof OfflineError || !(error instanceof Error) || !error.message
    ? t.errors.offline
    : error.message;
