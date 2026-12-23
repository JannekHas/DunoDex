/** Einheitliche Schreibweise: UPC-A (12 Stellen) ist dasselbe wie EAN-13 mit führender 0. */
export function normalizeBarcode(raw: string): string | null {
  const code = raw.trim();
  if (!/^\d+$/.test(code)) return null;
  if (code.length === 12) return `0${code}`;
  return code.length === 13 || code.length === 8 ? code : null;
}

/** Die letzte Ziffer ergibt sich aus den anderen. So fallen Tippfehler auf. */
export function hasValidCheckDigit(code: string): boolean {
  const digits = [...code].reverse().map(Number);
  return digits.reduce((sum, digit, i) => sum + digit * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

/** Von Hand eingetippter Barcode, Leerzeichen sind erlaubt. Null, wenn er nicht stimmen kann. */
export function typedBarcode(text: string): string | null {
  const code = normalizeBarcode(text.replace(/\s/g, ""));
  return code && hasValidCheckDigit(code) ? code : null;
}

/** Meldet einen Code erst, wenn er zweimal hintereinander gelesen wurde (gegen Lesefehler). */
export class DoubleCheck {
  private last: string | null = null;

  add(code: string): boolean {
    const confirmed = code === this.last;
    this.last = code;
    return confirmed;
  }
}
