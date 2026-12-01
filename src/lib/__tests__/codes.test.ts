import { describe, expect, it } from "vitest";
import { formatItemCode, isValidPrefix, normalizeItemCode, suggestPrefixes } from "../codes";

describe("normalizeItemCode", () => {
  it("entiende cómo se teclea un código con la prenda en la mano", () => {
    for (const input of ["AD-0042", "ad42", "AD 0042", "ad-42", "  Ad-0042 ", "AD.42"]) {
      expect(normalizeItemCode(input)).toBe("AD-0042");
    }
  });

  it("entiende el guion que manda un lector con otra distribución de teclado", () => {
    for (const input of ["ER/0001", "ER'0001", "ER?0001", "er´0001"]) {
      expect(normalizeItemCode(input)).toBe("ER-0001");
    }
  });

  it("admite prefijos de tres letras", () => {
    expect(normalizeItemCode("maf7")).toBe("MAF-0007");
  });

  it("descarta lo que no es un código", () => {
    expect(normalizeItemCode("blusa azul")).toBeNull();
    expect(normalizeItemCode("1234")).toBeNull();
    expect(normalizeItemCode("AD-0")).toBeNull();
  });
});

describe("formatItemCode", () => {
  it("rellena a cuatro dígitos y crece si hace falta", () => {
    expect(formatItemCode("AD", 1)).toBe("AD-0001");
    expect(formatItemCode("AD", 12345)).toBe("AD-12345");
  });
});

describe("prefijos", () => {
  it("propone iniciales a partir del nombre", () => {
    expect(suggestPrefixes("María Fernanda")).toContain("MF");
    expect(suggestPrefixes("Adrián")).toContain("AD");
  });

  it("no propone prefijos reservados ni inválidos", () => {
    expect(isValidPrefix("ADM")).toBe(false);
    expect(isValidPrefix("A")).toBe(false);
    expect(isValidPrefix("AD12")).toBe(false);
    expect(isValidPrefix("ad")).toBe(true);
  });
});
