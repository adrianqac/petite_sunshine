import { describe, expect, it } from "vitest";
import { formatMoneyShort, parsePriceToCents, salesTax, splitCommission, storeRateFor } from "../money";

describe("parsePriceToCents", () => {
  it("acepta lo que la gente teclea de verdad", () => {
    expect(parsePriceToCents("250")).toBe(25000);
    expect(parsePriceToCents("$250")).toBe(25000);
    expect(parsePriceToCents("1,250.50")).toBe(125050);
    expect(parsePriceToCents("250 pesos")).toBe(25000);
  });

  it("rechaza lo que no es un precio", () => {
    expect(parsePriceToCents("")).toBeNull();
    expect(parsePriceToCents("abc")).toBeNull();
    expect(parsePriceToCents("12.345")).toBeNull();
  });
});

describe("splitCommission", () => {
  it("no cobra nada a quien va en 0 %", () => {
    expect(splitCommission(29767, 0)).toEqual({ commissionCents: 0, payoutCents: 29767 });
  });

  it("la comisión y el pago siempre suman el total cobrado", () => {
    for (const total of [1, 99, 12345, 29767, 100000]) {
      for (const bps of [0, 500, 1500, 2000, 3333, 10000]) {
        const { commissionCents, payoutCents } = splitCommission(total, bps);
        expect(commissionCents + payoutCents).toBe(total);
        expect(commissionCents).toBeGreaterThanOrEqual(0);
        expect(payoutCents).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("aplica el porcentaje pactado", () => {
    expect(splitCommission(24186, 2000).commissionCents).toBe(4837);
  });
});

describe("storeRateFor", () => {
  it("el stock propio es todo de la tienda", () => {
    expect(storeRateFor({ role: "owner", storeRateBps: null }, 4000)).toBe(10000);
    expect(storeRateFor({ role: "owner", storeRateBps: 3000 }, 4000)).toBe(10000);
  });

  it("un consignante sin % propio usa el general", () => {
    expect(storeRateFor({ role: "consignor", storeRateBps: null }, 4000)).toBe(4000);
  });

  it("el % propio de un consignante gana sobre el general, aunque sea 0", () => {
    expect(storeRateFor({ role: "consignor", storeRateBps: 5000 }, 4000)).toBe(5000);
    expect(storeRateFor({ role: "consignor", storeRateBps: 0 }, 4000)).toBe(0);
  });

  it("con el reparto, tienda y consignante suman lo cobrado", () => {
    const rate = storeRateFor({ role: "consignor", storeRateBps: null }, 4000);
    expect(splitCommission(29767, rate)).toEqual({ commissionCents: 11907, payoutCents: 17860 });
  });
});

describe("formatMoneyShort", () => {
  it("omite los centavos cuando son cero", () => {
    expect(formatMoneyShort(25000)).toBe("$250");
    expect(formatMoneyShort(25050)).toContain("250.50");
  });
});

describe("salesTax", () => {
  it("cobra 9.75 % redondeado al centavo", () => {
    expect(salesTax(10000)).toBe(975);
    expect(salesTax(25000)).toBe(2438);
    expect(salesTax(0)).toBe(0);
  });
});
