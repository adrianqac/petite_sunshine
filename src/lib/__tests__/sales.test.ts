import { describe, expect, it } from "vitest";
import { allocateDiscount, formatFolio } from "../sales";
import { splitCommission } from "../money";

describe("allocateDiscount", () => {
  it("reparte el descuento en proporción a cada prenda", () => {
    expect(allocateDiscount([32000, 28000, 26000], 6000)).toEqual([2233, 1953, 1814]);
  });

  it("nunca regala ni se come un centavo", () => {
    const casos: [number[], number][] = [
      [[100, 100, 100], 1],
      [[333, 333, 334], 7],
      [[32000, 28000, 26000], 6000],
      [[1, 99999], 5000],
    ];
    for (const [bases, descuento] of casos) {
      const partes = allocateDiscount(bases, descuento);
      expect(partes.reduce((a, b) => a + b, 0)).toBe(descuento);
      partes.forEach((parte, i) => expect(parte).toBeLessThanOrEqual(bases[i]));
    }
  });

  it("no hace nada si no hay descuento", () => {
    expect(allocateDiscount([1000, 2000], 0)).toEqual([0, 0]);
  });

  it("un descuento del total deja el ticket en cero", () => {
    expect(allocateDiscount([1000, 2000], 3000)).toEqual([1000, 2000]);
  });
});

describe("ticket con varias consignantes", () => {
  it("el descuento pesa igual para todos y las cuentas cuadran", () => {
    const bases = [32000, 28000, 26000];
    // Stock propio (100 % tienda), consignante al general (40 %) y una con % propio (20 %).
    const tasas = [10000, 4000, 2000];
    const descuento = 6000;

    const partes = allocateDiscount(bases, descuento);
    const cobrados = bases.map((b, i) => b - partes[i]);
    const repartos = cobrados.map((c, i) => splitCommission(c, tasas[i]));

    // Lo cobrado al cliente es exactamente lo que suman los renglones.
    expect(cobrados.reduce((a, b) => a + b, 0)).toBe(
      bases.reduce((a, b) => a + b, 0) - descuento,
    );
    // Y lo que se reparte cuadra con lo cobrado, sin centavos perdidos.
    expect(repartos.reduce((a, r) => a + r.commissionCents + r.payoutCents, 0)).toBe(
      cobrados.reduce((a, b) => a + b, 0),
    );
    expect(repartos.map((r) => r.commissionCents)).toEqual([29767, 10419, 4837]);
    expect(repartos[0].payoutCents).toBe(0);
  });
});

describe("formatFolio", () => {
  it("numera los tickets de forma legible", () => {
    expect(formatFolio(1)).toBe("V-00001");
    expect(formatFolio(1234)).toBe("V-01234");
  });
});
