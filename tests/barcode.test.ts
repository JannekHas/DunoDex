import { describe, expect, it } from "vitest";
import { DoubleCheck, normalizeBarcode, typedBarcode } from "../src/barcode";

describe("Barcode", () => {
  it("behält EAN-13 und EAN-8", () => {
    expect(normalizeBarcode("4006381333931")).toBe("4006381333931");
    expect(normalizeBarcode("96385074")).toBe("96385074");
  });
  it("macht aus UPC-A dieselbe Nummer wie EAN-13", () => {
    expect(normalizeBarcode("036000291452")).toBe("0036000291452");
  });
  it("lehnt anderes ab", () => {
    expect(normalizeBarcode("https://example.com")).toBeNull();
    expect(normalizeBarcode("123")).toBeNull();
  });
  it("prüft eingetippte Barcodes auf Tippfehler", () => {
    expect(typedBarcode(" 4 006381 333931 ")).toBe("4006381333931");
    expect(typedBarcode("036000291452")).toBe("0036000291452");
    expect(typedBarcode("96385074")).toBe("96385074");
    expect(typedBarcode("4006381333932")).toBeNull();
    expect(typedBarcode("4006381339331")).toBeNull();
    expect(typedBarcode("")).toBeNull();
  });
  it("braucht zwei gleiche Lesungen hintereinander", () => {
    const check = new DoubleCheck();
    expect(["A", "B", "A", "A"].map((code) => check.add(code))).toEqual([false, false, false, true]);
  });
});
