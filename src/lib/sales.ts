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
  | "quantity"
  | "notEnoughStock"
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
    /** Solo en notEnoughStock: cuántas piezas quedan. */
    readonly available = 0,
  ) {
    super(subject ? `${code}: ${subject}` : code);
    this.name = "SaleError";
  }
}

export function formatFolio(saleId: number): string {
  return `V-${String(saleId).padStart(5, "0")}`;
}

/**
 * Junta los renglones de una venta que son piezas de la misma prenda, para
 * mostrarlos como "3 × Orejeras" en vez de tres líneas iguales. Conserva el
 * orden del ticket y suma los importes (total, parte de la tienda y del dueño);
 * el precio unitario es el del primer renglón.
 */
export function groupByCode<
  L extends { itemCode: string; lineTotalCents: number; commissionCents?: number; payoutCents?: number },
>(lines: L[]): (L & { quantity: number })[] {
  const groups = new Map<string, L & { quantity: number }>();
  for (const l of lines) {
    const g = groups.get(l.itemCode);
    if (g) {
      g.quantity += 1;
      g.lineTotalCents += l.lineTotalCents;
      if (g.commissionCents !== undefined) g.commissionCents += l.commissionCents ?? 0;
      if (g.payoutCents !== undefined) g.payoutCents += l.payoutCents ?? 0;
    } else {
      groups.set(l.itemCode, { ...l, quantity: 1 });
    }
  }
  return [...groups.values()];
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
  /** Piezas de esta prenda que se llevan (solo > 1 en prendas con varias piezas). Por defecto, 1. */
  quantity?: number;
  /** Precio de cada pieza. Si se omite, se cobra el precio de lista de la prenda. */
  unitPriceCents?: number;
  /** Descuento de cada pieza. */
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
 * congela el % de la tienda vigente para cada dueño, descuenta las existencias y
 * cierra los apartados. O queda todo, o no queda nada.
 *
 * Cada pieza vendida es su propio renglón: así cortes, reportes y descuentos
 * repartidos funcionan igual con una prenda única que con 10 orejeras iguales.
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

    for (const line of input.lines) {
      const item = byId.get(line.itemId);
      if (!item) throw new SaleError("missing", String(line.itemId));
      if (item.status === "sold" || item.stock === 0) throw new SaleError("alreadySold", item.code);
      if (item.status !== "available" && item.status !== "reserved") {
        throw new SaleError("unavailable", item.code);
      }
      const qty = line.quantity ?? 1;
      if (!Number.isInteger(qty) || qty < 1) throw new SaleError("quantity", item.code);
      if (qty > item.stock) throw new SaleError("notEnoughStock", item.code, item.stock);
    }

    const supplierIds = [...new Set(rows.map((r) => r.supplierId))];
    const supplierRows = await tx
      .select()
      .from(suppliers)
      .where(inArray(suppliers.id, supplierIds));
    const supplierById = new Map(supplierRows.map((s) => [s.id, s]));
    const settings = await getBusinessSettings(tx);

    // Una entrada por pieza: "3 orejeras" se vuelven tres renglones iguales.
    const priced = input.lines.flatMap((line) => {
      const item = byId.get(line.itemId)!;
      const unitPrice = line.unitPriceCents ?? item.listPriceCents;
      const lineDiscount = line.lineDiscountCents ?? 0;
      if (unitPrice < 0 || lineDiscount < 0) throw new SaleError("negative");
      if (lineDiscount > unitPrice) {
        throw new SaleError("lineDiscount", item.code);
      }
      const unit = { item, unitPrice, lineDiscount, base: unitPrice - lineDiscount };
      return Array.from({ length: line.quantity ?? 1 }, () => unit);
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

    // Se agota → vendida. Si quedan piezas sigue en piso, disponible aunque
    // estuviera apartada: el apartado se cierra abajo porque ya se lo llevó.
    for (const line of input.lines) {
      const item = byId.get(line.itemId)!;
      const stock = item.stock - (line.quantity ?? 1);
      await tx
        .update(items)
        .set(
          stock === 0
            ? { stock, status: "sold", soldAt, updatedAt: new Date() }
            : { stock, status: "available", updatedAt: new Date() },
        )
        .where(eq(items.id, item.id));
    }

    await tx
      .update(reservations)
      .set({ status: "converted" })
      .where(and(inArray(reservations.itemId, ids), eq(reservations.status, "active")));

    return { sale, lines: insertedLines, folio: formatFolio(sale.id) };
  });
}
