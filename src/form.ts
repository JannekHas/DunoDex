import { addDays } from "../shared/rules";
import type { Variety } from "../shared/types";
import { button, el } from "./dom";
import { t } from "./texts";

export interface CanChoice {
  varietyId: string | null;
  custom: { name: string; mg: number } | null;
  ml: number;
  day: string;
}

interface Options {
  title: string;
  info?: string;
  varieties: Variety[];
  selected?: string;
  ml?: number;
  /** Nur die Sorte wählen, ohne Größe und ohne freie Eingabe. */
  onlyVariety?: boolean;
  /** Für Nachträge: Tag wählen, spätestens gestern. */
  pastDaysBefore?: string;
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
  if (!options.selected) select.append(new Option(t.pleaseChoose, "", true, true));
  for (const variety of [...options.varieties].sort((a, b) => a.name.localeCompare(b.name, "de"))) {
    select.append(new Option(variety.name, variety.id));
  }
  if (!options.onlyVariety) select.append(new Option(t.missing, MISSING));
  if (options.selected) select.value = options.selected;

  const ml = number(String(options.ml ?? 500), 1, 3000);
  const name = el("input");
  name.maxLength = 60;
  const mg = number("160", 0, 1000);
  const custom = el("div", "fields", field(t.name, name), field(t.caffeine, mg));
  const day = el("input");
  if (options.pastDaysBefore) {
    day.type = "date";
    day.required = true;
    day.value = day.max = addDays(options.pastDaysBefore, -1);
  }
  const update = () => {
    custom.hidden = select.value !== MISSING;
    name.required = !custom.hidden;
    mg.disabled = custom.hidden;
  };
  select.addEventListener("change", update);
  update();

  return new Promise((resolve) => {
    let result: CanChoice | null = null;
    const dialog = el("dialog", "sheet");
    const save = el("button", "primary", t.save);
    const form = el(
      "form",
      "fields",
      el("h2", "", options.title),
      options.info ? el("p", "", options.info) : null,
      field(t.variety, select),
      custom,
      options.onlyVariety ? null : field(t.size, ml),
      options.pastDaysBefore ? field(t.day, day) : null,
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
