import { and, desc, eq, getTableColumns, gt, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { items, saleItems, sales, settlements, suppliers } from "@/db/schema";

const totals = {
  itemsSold: sql<number>`count(*)::int`,
  grossCents: sql<number>`coalesce(sum(${saleItems.lineTotalCents}), 0)::int`,
  commissionCents: sql<number>`coalesce(sum(${saleItems.commissionCents}), 0)::int`,
  payoutCents: sql<number>`coalesce(sum(${saleItems.payoutCents}), 0)::int`,
};

/** Lo que se vendió de un dueño en un periodo, lo que se quedó la tienda y lo que le toca a él. */
export async function supplierEarnings(supplierId: number, from: Date, to: Date) {
  const [row] = await db
    .select(totals)
    .from(saleItems)
    .where(
      and(
        eq(saleItems.supplierId, supplierId),
        gte(saleItems.soldAt, from),
        lte(saleItems.soldAt, to),
      ),
    );
  return row ?? { itemsSold: 0, grossCents: 0, commissionCents: 0, payoutCents: 0 };
}

/** El mismo corte, pero de todos los dueños. Es la vista que contesta "¿cómo nos fue?". */
export async function earningsBySupplier(from: Date, to: Date) {
  return db
    .select({
      supplierId: suppliers.id,
      supplierName: suppliers.displayName,
      prefix: suppliers.codePrefix,
      role: suppliers.role,
      ...totals,
    })
    .from(saleItems)
    .innerJoin(suppliers, eq(suppliers.id, saleItems.supplierId))
    .where(and(gte(saleItems.soldAt, from), lte(saleItems.soldAt, to)))
    .groupBy(suppliers.id, suppliers.displayName, suppliers.codePrefix, suppliers.role)
    .orderBy(desc(sql`sum(${saleItems.lineTotalCents})`));
}

export async function recentSaleLines(supplierId: number | null, limit = 30) {
  return db
    .select({
      line: saleItems,
      channel: sales.channel,
      supplierName: suppliers.displayName,
    })
    .from(saleItems)
    .innerJoin(sales, eq(sales.id, saleItems.saleId))
    .innerJoin(suppliers, eq(suppliers.id, saleItems.supplierId))
    .where(supplierId === null ? undefined : eq(saleItems.supplierId, supplierId))
    .orderBy(desc(saleItems.soldAt))
    .limit(limit);
}

/**
 * Paga a un consignante todo lo pendiente hasta `periodEnd`: congela sus
 * renglones vendidos sin liquidar en un corte. Cerrar el corte ES entregar el
 * dinero, así que queda como pagado de una vez. El FOR UPDATE evita que dos
 * clics seguidos liquiden los mismos renglones dos veces.
 */
export async function createConsignorSettlement(supplierId: number, periodEnd: Date, note?: string) {
  return db.transaction(async (tx) => {
    const lines = (
      await tx
        .select({ line: saleItems })
        .from(saleItems)
        .where(
          and(
            eq(saleItems.supplierId, supplierId),
            isNull(saleItems.settlementId),
            gt(saleItems.payoutCents, 0),
            lte(saleItems.soldAt, periodEnd),
          ),
        )
        .for("update")
    ).map((r) => r.line);

    if (lines.length === 0) return null;

    const periodStart = lines.reduce((min, l) => (l.soldAt < min ? l.soldAt : min), lines[0].soldAt);
    const [settlement] = await tx
      .insert(settlements)
      .values({
        supplierId,
        kind: "owner_payout",
        periodStart,
        periodEnd,
        grossCents: lines.reduce((a, l) => a + l.lineTotalCents, 0),
        commissionCents: lines.reduce((a, l) => a + l.commissionCents, 0),
        payoutCents: lines.reduce((a, l) => a + l.payoutCents, 0),
        status: "paid",
        paidAt: new Date(),
        note: note ?? null,
      })
      .returning();

    await tx
      .update(saleItems)
      .set({ settlementId: settlement.id })
      .where(
        inArray(
          saleItems.id,
          lines.map((l) => l.id),
        ),
      );

    return { settlement, itemCount: lines.length };
  });
}

/** Renglones vendidos de un dueño que todavía no se le pagan, del más reciente al más viejo. */
export async function pendingLines(supplierId: number) {
  return db
    .select()
    .from(saleItems)
    .where(and(eq(saleItems.supplierId, supplierId), isNull(saleItems.settlementId), gt(saleItems.payoutCents, 0)))
    .orderBy(desc(saleItems.soldAt));
}

export async function listSettlements(supplierId: number | null) {
  return db
    .select({ settlement: settlements, supplierName: suppliers.displayName })
    .from(settlements)
    .innerJoin(suppliers, eq(suppliers.id, settlements.supplierId))
    .where(supplierId === null ? undefined : eq(settlements.supplierId, supplierId))
    .orderBy(desc(settlements.createdAt))
    .limit(50);
}

/**
 * Historial de tickets. Una proveedora ve los tickets donde se vendió algo suyo
 * (con sus renglones nada más); los dueños ven todo completo.
 */
export async function listSales(supplierId: number | null, limit = 40) {
  const salesRows = await db
    .select({ sale: sales, soldBy: suppliers.displayName })
    .from(sales)
    .innerJoin(suppliers, eq(suppliers.id, sales.soldBySupplierId))
    .where(
      supplierId === null
        ? undefined
        : sql`exists (select 1 from ${saleItems} si where si.sale_id = ${sales.id} and si.supplier_id = ${supplierId})`,
    )
    .orderBy(desc(sales.soldAt))
    .limit(limit);

  if (salesRows.length === 0) return [];

  const ids = salesRows.map((r) => r.sale.id);
  const lines = await db
    .select({ line: saleItems, supplierName: suppliers.displayName })
    .from(saleItems)
    .innerJoin(suppliers, eq(suppliers.id, saleItems.supplierId))
    .where(
      supplierId === null
        ? inArray(saleItems.saleId, ids)
        : and(inArray(saleItems.saleId, ids), eq(saleItems.supplierId, supplierId)),
    );

  const bySale = new Map<number, typeof lines>();
  for (const l of lines) {
    const list = bySale.get(l.line.saleId) ?? [];
    list.push(l);
    bySale.set(l.line.saleId, list);
  }

  return salesRows.map((r) => ({ ...r, lines: bySale.get(r.sale.id) ?? [] }));
}

/** Una venta con todos sus renglones, para reimprimir su ticket. */
export async function getSale(saleId: number) {
  const [row] = await db
    .select({ sale: sales, soldBy: suppliers.displayName })
    .from(sales)
    .innerJoin(suppliers, eq(suppliers.id, sales.soldBySupplierId))
    .where(eq(sales.id, saleId));
  if (!row) return null;

  // La nota se lee de la prenda: es lo que se anotó al darla de alta (p. ej. un detalle a la vista).
  const lines = await db
    .select({ ...getTableColumns(saleItems), itemNotes: items.notes })
    .from(saleItems)
    .innerJoin(items, eq(items.id, saleItems.itemId))
    .where(eq(saleItems.saleId, saleId))
    .orderBy(saleItems.id);
  return { ...row, lines };
}

export type ConsignorPending = {
  supplierId: number;
  supplierName: string;
  prefix: string;
  phone: string | null;
  items: number;
  grossCents: number;
  /** Lo que se queda la tienda de esas ventas. */
  commissionCents: number;
  /** Lo que hay que entregarle. */
  payoutCents: number;
};

/**
 * Lo vendido que todavía no se le paga a cada dueño. `scope` null = todos (solo
 * los que tienen algo pendiente); un id = solo ese, aunque esté en ceros.
 */
export async function consignorPending(scope: number | null): Promise<ConsignorPending[]> {
  const rows = await db
    .select({
      supplierId: saleItems.supplierId,
      items: sql<number>`count(*)::int`,
      grossCents: sql<number>`coalesce(sum(${saleItems.lineTotalCents}), 0)::int`,
      commissionCents: sql<number>`coalesce(sum(${saleItems.commissionCents}), 0)::int`,
      payoutCents: sql<number>`coalesce(sum(${saleItems.payoutCents}), 0)::int`,
    })
    .from(saleItems)
    .where(
      and(
        isNull(saleItems.settlementId),
        gt(saleItems.payoutCents, 0),
        scope === null ? undefined : eq(saleItems.supplierId, scope),
      ),
    )
    .groupBy(saleItems.supplierId);
  const byId = new Map(rows.map((r) => [r.supplierId, r]));

  const people = await db
    .select({ id: suppliers.id, name: suppliers.displayName, prefix: suppliers.codePrefix, phone: suppliers.phone })
    .from(suppliers)
    .where(scope === null ? inArray(suppliers.id, [0, ...byId.keys()]) : eq(suppliers.id, scope));

  return people
    .map((p): ConsignorPending => {
      const r = byId.get(p.id);
      return {
        supplierId: p.id,
        supplierName: p.name,
        prefix: p.prefix,
        phone: p.phone,
        items: r?.items ?? 0,
        grossCents: r?.grossCents ?? 0,
        commissionCents: r?.commissionCents ?? 0,
        payoutCents: r?.payoutCents ?? 0,
      };
    })
    .sort((a, b) => b.payoutCents - a.payoutCents);
}
