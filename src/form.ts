import { addDays } from "../shared/rules";
import type { Variety } from "../shared/types";
import { typedBarcode } from "./barcode";
import { button, el } from "./dom";
import { t } from "./texts";

export interface CanChoice {
  varietyId: string | null;
  custom: { name: string; mg: number } | null;
  ml: number;
  day: string;
  drunk: boolean;
}

interface Options {
  title: string;
  info?: string;
  varieties: Variety[];
  selected?: string;
  ml?: number;
  /** Vorbelegung für eine Dose, deren Sorte in der Liste fehlt. */
  custom?: { name: string; mg: number };
  /** Beim Bearbeiten: Haken für nicht getrunkene Dosen. */
  drunk?: boolean;
  /** Beim Bearbeiten: Grund, warum die Sorte feststeht. */
  locked?: string;
  /** Beim Bearbeiten: führt zur Kamera. */
  newPhoto?: () => void;
  /** Nur die Sorte wählen, ohne Größe und ohne freie Eingabe. */
  onlyVariety?: boolean;
  /** Für Nachträge: Tag wählen, spätestens gestern. */
  pastDaysBefore?: string;
}

/** Barcode von Hand. Liefert null, wenn abgebrochen wurde. */
export function typeBarcode(): Promise<string | null> {
  return new Promise((resolve) => {
    let code: string | null = null;
    const dialog = el("dialog", "sheet");
    const input = el("input");
    Object.assign(input, { inputMode: "numeric", autocomplete: "off", maxLength: 20 });
    const problem = el("p", "tip");
    problem.setAttribute("role", "alert");
    problem.hidden = true;
    const form = el(
      "form",
      "fields",
      el("h2", "", t.typeBarcode),
      el("label", "field", el("span", "", t.typeBarcodeInfo), input),
      problem,
      el("div", "row", button(t.cancel, "secondary", () => dialog.close()), el("button", "primary", t.fuseNext)),
    );
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      code = typedBarcode(input.value);
      if (code) return dialog.close();
      problem.textContent = t.typeBarcodeWrong;
      problem.hidden = false;
      input.focus();
    });
    dialog.append(form);
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(code);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

const MISSING = "?";

/** Dialog zum Wählen von Sorte und Größe. Liefert null, wenn abgebrochen wurde. */
export function chooseCan(options: Options): Promise<CanChoice | null> {
  const field = (label: string, input: HTMLElement) => el("label", "field", el("span", "", label), input);
  const number = (value: string, min: number, max: number) => {
    const input = el("input");
    Object.assign(input, { type: "number", inputMode: "numeric", required: true, value, min: `${min}`, max: `${max}`, step: "1" });
    return input;
  };

  const select = el("select");
  select.required = true;
  // Ohne Vorauswahl muss man bewusst wählen, sonst speichert man leicht die falsche Sorte.
  if (!options.selected && !options.custom) select.append(new Option(t.pleaseChoose, "", true, true));
  for (const variety of [...options.varieties].sort((a, b) => a.name.localeCompare(b.name, "de"))) {
    select.append(new Option(variety.name, variety.id));
  }
  if (!options.onlyVariety) select.append(new Option(t.missing, MISSING));
  if (options.selected) select.value = options.selected;
  if (options.custom) select.value = MISSING;
  select.disabled = options.locked !== undefined;

  const ml = number(String(options.ml ?? 500), 1, 3000);
  const name = el("input");
  name.maxLength = 60;
  name.value = options.custom?.name ?? "";
  const mg = number(String(options.custom?.mg ?? 160), 0, 1000);
  const custom = el("div", "fields", field(t.name, name), field(t.caffeine, mg));
  const day = el("input");
  if (options.pastDaysBefore) {
    day.type = "date";
    day.required = true;
    day.value = day.max = addDays(options.pastDaysBefore, -1);
  }
  const notDrunk = el("input");
  notDrunk.type = "checkbox";
  notDrunk.checked = options.drunk === false;
  const update = () => {
    custom.hidden = select.value !== MISSING;
    name.required = !custom.hidden;
    mg.disabled = custom.hidden;
  };
  select.addEventListener("change", update);
  update();

  const heading = el("h2", "", options.title);
  // Beim Bearbeiten soll nicht gleich die Tastatur aufgehen.
  if (options.drunk !== undefined) {
    heading.tabIndex = -1;
    heading.autofocus = true;
  }

  return new Promise((resolve) => {
    let result: CanChoice | null = null;
    const dialog = el("dialog", "sheet");
    const save = el("button", "primary", t.save);
    const form = el(
      "form",
      "fields",
      heading,
      options.info ? el("p", "", options.info) : null,
      field(t.variety, select),
      options.locked ? el("p", "tip", options.locked) : null,
      custom,
      options.onlyVariety ? null : field(t.size, ml),
      options.pastDaysBefore ? field(t.day, day) : null,
      options.drunk === undefined ? null : el("label", "check", notDrunk, t.notDrunk),
      options.newPhoto
        ? button(t.newPhoto, "secondary wide", () => {
            dialog.close();
            options.newPhoto!();
          })
        : null,
      el("div", "row", button(t.cancel, "secondary", () => dialog.close()), save),
    );
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const missing = select.value === MISSING;
      result = {
        varietyId: missing ? null : select.value,
        custom: missing ? { name: name.value.trim(), mg: mg.valueAsNumber } : null,
        ml: ml.valueAsNumber,
        day: day.value,
        drunk: !notDrunk.checked,
      };
      dialog.close();
    });
    dialog.append(form);
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(result);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
