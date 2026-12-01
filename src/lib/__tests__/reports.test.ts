import { describe, expect, it } from "vitest";
import { aggregateSales, customerKey, recoveryProgress, type ReportLine } from "../reports";
import { toCsv } from "../csv";
import { resolvePeriod } from "../dates";

const line = (over: Partial<ReportLine> = {}): ReportLine => ({
  saleId: 1,
  soldAt: new Date(2026, 8, 18, 12),
  lineTotalCents: 10000,
  commissionCents: 0,
  payoutCents: 10000,
  supplierRole: "owner",
  sellerRole: "owner",
  sellerCommissionCents: 0,
  category: "Blusa",
  gender: "mujer",
  brand: "Zara",
  channel: "presencial",
  paymentMethod: "efectivo",
  customerName: null,
  customerContact: null,
  ...over,
});

describe("aggregateSales", () => {
  it("cuenta tickets distintos y calcula el ticket promedio", () => {
    const r = aggregateSales(
      [line({ saleId: 1 }), line({ saleId: 1, lineTotalCents: 5000 }), line({ saleId: 2, lineTotalCents: 15000 })],
      null,
    );
    expect(r.tickets).toBe(2);
    expect(r.itemsSold).toBe(3);
    expect(r.grossCents).toBe(30000);
    expect(r.avgTicketCents).toBe(15000);
  });

  it("en la vista de la tienda, lo de un consignante solo deja la parte de la tienda", () => {
    const r = aggregateSales(
      [
        line({ payoutCents: 10000 }),
        line({ saleId: 2, supplierRole: "consignor", lineTotalCents: 10000, commissionCents: 2000, payoutCents: 8000 }),
      ],
      null,
    );
    expect(r.keptCents).toBe(12000);
  });

  it("en la vista de una persona, lo que le toca es su pago", () => {
    const r = aggregateSales(
      [line({ supplierRole: "consignor", lineTotalCents: 10000, commissionCents: 2000, payoutCents: 8000 })],
      7,
    );
    expect(r.keptCents).toBe(8000);
  });

  it("ordena lo más vendido por piezas y desempata por dinero", () => {
    const r = aggregateSales(
      [
        line({ category: "Jeans", lineTotalCents: 30000 }),
        line({ category: "Blusa", lineTotalCents: 10000 }),
        line({ category: "Blusa", lineTotalCents: 10000 }),
        line({ category: "Falda", lineTotalCents: 5000 }),
      ],
      null,
    );
    expect(r.byCategory.map((c) => c.label)).toEqual(["Blusa", "Jeans", "Falda"]);
  });

  it("agrupa a un cliente aunque cambien mayúsculas y espacios, y separa a los anónimos", () => {
    const r = aggregateSales(
      [
        line({ saleId: 1, customerName: "Ana  Pérez" }),
        line({ saleId: 2, customerName: "  ana pérez ", customerContact: "555-1" }),
        line({ saleId: 3, customerName: "Luis", lineTotalCents: 99999 }),
        line({ saleId: 4, customerName: "   " }),
      ],
      null,
    );
    const ana = r.byCustomer.find((c) => c.key === "ana pérez")!;
    expect(ana.tickets).toBe(2);
    expect(ana.grossCents).toBe(20000);
    expect(ana.contact).toBe("555-1");
    expect(r.byCustomer[0].name).toBe("Luis");
    expect(r.walkIn).toEqual({ items: 1, grossCents: 10000 });
  });

  it("separa lo vendido de hombre y de mujer", () => {
    const r = aggregateSales([line(), line({ gender: "hombre", lineTotalCents: 50000 }), line()], null);
    expect(r.byGender.map((g) => [g.label, g.items])).toEqual([["mujer", 2], ["hombre", 1]]);
  });

  it("agrupa por día local, del más reciente al más viejo", () => {
    const r = aggregateSales(
      [line({ soldAt: new Date(2026, 8, 17, 23, 30) }), line({ soldAt: new Date(2026, 8, 18, 0, 5) })],
      null,
    );
    expect(r.byDay.map((d) => d.key)).toEqual(["2026-09-18", "2026-09-17"]);
  });

  it("deja las prendas sin marca fuera del ranking de marcas", () => {
    const r = aggregateSales([line({ brand: null }), line({ brand: "Zara" }), line({ brand: " zara " })], null);
    expect(r.byBrand.map((b) => b.label)).toEqual(["Zara"]);
    expect(r.unbranded?.items).toBe(1);
  });
});

describe("keptCents con ventas nuevas", () => {
  it("el stock propio es todo de la tienda y de la consignación solo su parte", () => {
    const r = aggregateSales(
      [
        line({ lineTotalCents: 35000, commissionCents: 35000, payoutCents: 0, supplierRole: "owner", sellerRole: "employee" }),
        line({ saleId: 2, lineTotalCents: 30000, commissionCents: 12000, payoutCents: 18000, supplierRole: "consignor", sellerRole: "employee" }),
      ],
      null,
    );
    expect(r.keptCents).toBe(35000 + 12000);
  });
});

describe("keptCents con renglones del modelo anterior (comisión por vender ajeno)", () => {
  it("si el dueño y quien cobró eran socios, todo se quedaba en el negocio", () => {
    const r = aggregateSales(
      [line({ lineTotalCents: 45000, commissionCents: 0, payoutCents: 36000, supplierRole: "owner", sellerRole: "owner", sellerCommissionCents: 9000 })],
      null,
    );
    expect(r.keptCents).toBe(45000);
  });

  it("si la cobró alguien que no era socio, su comisión por vender salía del negocio", () => {
    const r = aggregateSales(
      [line({ lineTotalCents: 45000, commissionCents: 0, payoutCents: 36000, supplierRole: "owner", sellerRole: "consignor", sellerCommissionCents: 9000 })],
      null,
    );
    expect(r.keptCents).toBe(36000);
  });

  it("si un socio cobró prenda ajena, su comisión por vender se quedaba, además de la comisión normal", () => {
    const r = aggregateSales(
      [
        line({
          lineTotalCents: 26000,
          commissionCents: 5200,
          payoutCents: 15600,
          supplierRole: "consignor",
          sellerRole: "owner",
          sellerCommissionCents: 5200,
        }),
      ],
      null,
    );
    expect(r.keptCents).toBe(5200 + 5200);
  });

  it("si ni el dueño ni quien cobró eran socios, solo se quedaba la comisión normal", () => {
    const r = aggregateSales(
      [
        line({
          lineTotalCents: 26000,
          commissionCents: 5200,
          payoutCents: 15600,
          supplierRole: "consignor",
          sellerRole: "consignor",
          sellerCommissionCents: 5200,
        }),
      ],
      null,
    );
    expect(r.keptCents).toBe(5200);
  });
});

describe("keptCents en la vista de una persona", () => {
  it("es su pago como dueño, sin importar quién vendió el renglón", () => {
    const r = aggregateSales(
      [line({ payoutCents: 8000, sellerRole: "consignor", sellerCommissionCents: 2000 })],
      7,
    );
    expect(r.keptCents).toBe(8000);
  });
});

describe("customerKey", () => {
  it("devuelve null para vacío", () => {
    expect(customerKey(null)).toBeNull();
    expect(customerKey("  ")).toBeNull();
  });
});

describe("recoveryProgress", () => {
  it("marca ganancia cuando lo recuperado supera lo invertido", () => {
    expect(recoveryProgress(100000, 150000)).toEqual({ profitCents: 50000, recoveredPct: 150 });
  });
  it("marca lo que falta cuando todavía no se recupera", () => {
    expect(recoveryProgress(100000, 25000)).toEqual({ profitCents: -75000, recoveredPct: 25 });
  });
  it("no inventa un porcentaje sin inversión", () => {
    expect(recoveryProgress(0, 5000).recoveredPct).toBeNull();
  });
});

describe("toCsv", () => {
  it("escapa comas, comillas y saltos de línea", () => {
    const out = toCsv(["a", "b"], [['x,"y"', "l1\nl2"]]);
    expect(out).toContain('"x,""y""","l1\nl2"');
  });
  it("neutraliza celdas que Excel leería como fórmula", () => {
    const out = toCsv(["c"], [["=HYPERLINK(\"http://x\")"], ["+1"], ["@a"]]);
    expect(out).toContain("'=HYPERLINK");
    expect(out).toContain("'+1");
    expect(out).toContain("'@a");
  });
  it("no toca los números negativos reales", () => {
    expect(toCsv(["c"], [[-5]])).toContain("\r\n-5\r\n");
  });
});

describe("resolvePeriod", () => {
  const ref = new Date(2026, 8, 18, 15); // viernes 18 de septiembre de 2026
  it("la semana empieza en lunes", () => {
    const p = resolvePeriod("semana", ref);
    expect(p.from).toEqual(new Date(2026, 8, 14, 0, 0, 0, 0));
    expect(p.to.getDate()).toBe(20);
  });
  it("cae en el mes actual con valores desconocidos", () => {
    expect(resolvePeriod("xyz", ref).key).toBe("mes");
    expect(resolvePeriod(undefined, ref).from).toEqual(new Date(2026, 8, 1));
  });
  it("hoy cubre solo el día", () => {
    const p = resolvePeriod("hoy", ref);
    expect(p.from.getDate()).toBe(18);
    expect(p.to.getDate()).toBe(18);
  });
});
