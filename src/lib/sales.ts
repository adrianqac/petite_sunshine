import { eq, inArray, and } from "drizzle-orm";
import { db } from "@/db";
import { items, sales, saleItems, suppliers, reservations } from "@/db/schema";
import { salesTax, splitCommission, storeRateFor, SALES_TAX_RATE_BPS } from "./money";
import { getBusinessSettings } from "./settings";

export type SaleErrorCode =
  | "empty"
  | "duplicate"
  | "missing"
  | "alreadySold"
  | "unavailable"
  | "negative"
  | "lineDiscount"
  | "ticketDiscount";

/**
 * Venta rechazada. `code` y `subject` (la prenda en cuestión) permiten mostrar
 * el mensaje en el idioma de quien cobra (`messages.sell.errors`).
 */
export class SaleError extends Error {
  constructor(
    readonly code: SaleErrorCode,
    readonly subject = "",
  ) {
    super(subject ? `${code}: ${subject}` : code);
    this.name = "SaleError";
  }
}

export function formatFolio(saleId: number): string {
  return `V-${String(saleId).padStart(5, "0")}`;
}

/**
 * Reparte un descuento global entre los renglones, en proporción a lo que pesa
 * cada uno. Importa más de lo que parece: si un ticket lleva prendas de dos
 * proveedoras y se hace un "te lo dejo en 400", el descuento tiene que dolerle
 * a los dos en la misma medida, no solo al que puso la prenda más cara.
 *
 * Los centavos sobrantes del redondeo se asignan a los renglones más grandes,
 * de modo que la suma de las partes es exactamente el descuento pactado.
 */
export function allocateDiscount(lineBases: number[], discount: number): number[] {
  const total = lineBases.reduce((a, b) => a + b, 0);
  if (discount <= 0 || total <= 0) return lineBases.map(() => 0);
  if (discount >= total) return [...lineBases];

  const exact = lineBases.map((base) => (base * discount) / total);
  const shares = exact.map(Math.floor);
  let remainder = discount - shares.reduce((a, b) => a + b, 0);

  const order = exact
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || lineBases[b.index] - lineBases[a.index]);

  for (let i = 0; remainder > 0; i = (i + 1) % order.length) {
    shares[order[i].index] += 1;
    remainder -= 1;
  }
  return shares;
}

export type SaleLineInput = {
  itemId: number;
  /** Si se omite, se cobra el precio de lista de la prenda. */
  unitPriceCents?: number;
  lineDiscountCents?: number;
};

export type RegisterSaleInput = {
  lines: SaleLineInput[];
  soldBySupplierId: number;
  channel: (typeof sales.$inferInsert)["channel"];
  paymentMethod: (typeof sales.$inferInsert)["paymentMethod"];
  saleDiscountCents?: number;
  customerName?: string | null;
  customerContact?: string | null;
  notes?: string | null;
  soldAt?: Date;
};

/**
 * Registra una venta completa en una sola transacción: bloquea las prendas,
 * congela el % de la tienda vigente para cada dueño, marca el inventario y cierra
 * los apartados. O queda todo, o no queda nada.
 */
export async function registerSale(input: RegisterSaleInput) {
  if (input.lines.length === 0) throw new SaleError("empty");

  const ids = input.lines.map((l) => l.itemId);
  if (new Set(ids).size !== ids.length) {
    throw new SaleError("duplicate");
  }

  return db.transaction(async (tx) => {
    // FOR UPDATE: si dos personas cobran la misma prenda al mismo tiempo, la
    // segunda espera aquí y luego encuentra la prenda ya vendida.
    const rows = await tx.select().from(items).where(inArray(items.id, ids)).for("update");
    const byId = new Map(rows.map((r) => [r.id, r]));

    for (const id of ids) {
      const item = byId.get(id);
      if (!item) throw new SaleError("missing", String(id));
      if (item.status === "sold") throw new SaleError("alreadySold", item.code);
      if (item.status !== "available" && item.status !== "reserved") {
        throw new SaleError("unavailable", item.code);
      }
    }

    const supplierIds = [...new Set(rows.map((r) => r.supplierId))];
    const supplierRows = await tx
      .select()
      .from(suppliers)
      .where(inArray(suppliers.id, supplierIds));
    const supplierById = new Map(supplierRows.map((s) => [s.id, s]));
    const settings = await getBusinessSettings(tx);

    const priced = input.lines.map((line) => {
      const item = byId.get(line.itemId)!;
      const unitPrice = line.unitPriceCents ?? item.listPriceCents;
      const lineDiscount = line.lineDiscountCents ?? 0;
      if (unitPrice < 0 || lineDiscount < 0) throw new SaleError("negative");
      if (lineDiscount > unitPrice) {
        throw new SaleError("lineDiscount", item.code);
      }
      return { item, unitPrice, lineDiscount, base: unitPrice - lineDiscount };
    });

    const saleDiscount = input.saleDiscountCents ?? 0;
    const basesTotal = priced.reduce((a, l) => a + l.base, 0);
    if (saleDiscount > basesTotal) {
      throw new SaleError("ticketDiscount");
    }
    const shares = allocateDiscount(
      priced.map((l) => l.base),
      saleDiscount,
    );

    const subtotal = priced.reduce((a, l) => a + l.unitPrice, 0);
    const totalDiscount = priced.reduce((a, l) => a + l.lineDiscount, 0) + saleDiscount;
    const taxable = basesTotal - saleDiscount;
    const tax = salesTax(taxable);
    const total = taxable + tax;
    const soldAt = input.soldAt ?? new Date();

    const [sale] = await tx
      .insert(sales)
      .values({
        channel: input.channel,
        paymentMethod: input.paymentMethod,
        customerName: input.customerName ?? null,
        customerContact: input.customerContact ?? null,
        subtotalCents: subtotal,
        discountCents: totalDiscount,
        taxRateBps: SALES_TAX_RATE_BPS,
        taxCents: tax,
        totalCents: total,
        soldBySupplierId: input.soldBySupplierId,
        notes: input.notes ?? null,
        soldAt,
      })
      .returning();

    const lineValues = priced.map((line, i) => {
      const lineTotal = line.base - shares[i];
      const supplier = supplierById.get(line.item.supplierId)!;
      const rateBps = storeRateFor(supplier, settings.consignmentRateBps);
      const { commissionCents, payoutCents } = splitCommission(lineTotal, rateBps);
      return {
        saleId: sale.id,
        itemId: line.item.id,
        supplierId: supplier.id,
        itemCode: line.item.code,
        itemTitle: line.item.title,
        unitPriceCents: line.unitPrice,
        lineDiscountCents: line.lineDiscount + shares[i],
        lineTotalCents: lineTotal,
        commissionRateBps: rateBps,
        commissionCents,
        payoutCents,
        soldAt,
      };
    });

    const insertedLines = await tx.insert(saleItems).values(lineValues).returning();

    await tx
      .update(items)
      .set({ status: "sold", soldAt, updatedAt: new Date() })
      .where(inArray(items.id, ids));

    await tx
      .update(reservations)
      .set({ status: "converted" })
      .where(and(inArray(reservations.itemId, ids), eq(reservations.status, "active")));

    return { sale, lines: insertedLines, folio: formatFolio(sale.id) };
  });
}
