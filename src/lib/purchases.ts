import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { items, purchases, suppliers } from "@/db/schema";
import { dayKey } from "./dates";
import type { Scope } from "./reports";

export type NewPurchaseInput = {
  supplierId: number;
  createdBySupplierId: number;
  description: string;
  amountCents: number;
  purchasedOn: string;
  vendorName?: string | null;
  isInitial?: boolean;
  notes?: string | null;
};

export async function createPurchase(input: NewPurchaseInput) {
  const [row] = await db
    .insert(purchases)
    .values({
      supplierId: input.supplierId,
      createdBySupplierId: input.createdBySupplierId,
      description: input.description.trim(),
      amountCents: input.amountCents,
      purchasedOn: input.purchasedOn,
      vendorName: input.vendorName?.trim() || null,
      isInitial: input.isInitial ?? false,
      notes: input.notes?.trim() || null,
    })
    .returning();
  return row;
}

/** Compras con cuántas prendas se han ligado a cada una y cuánto valen a precio de lista. */
export async function listPurchases(scope: Scope, from?: Date, to?: Date) {
  return db
    .select({
      purchase: purchases,
      supplierName: suppliers.displayName,
      supplierPrefix: suppliers.codePrefix,
      itemCount: sql<number>`(select count(*)::int from ${items} i where i.purchase_id = ${purchases.id})`,
      listValueCents: sql<number>`(select coalesce(sum(i.list_price_cents), 0)::int from ${items} i where i.purchase_id = ${purchases.id})`,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(suppliers.id, purchases.supplierId))
    .where(
      and(
        scope === null ? undefined : eq(purchases.supplierId, scope),
        from ? gte(purchases.purchasedOn, dayKey(from)) : undefined,
        to ? lte(purchases.purchasedOn, dayKey(to)) : undefined,
      ),
    )
    .orderBy(desc(purchases.purchasedOn), desc(purchases.id))
    .limit(200);
}

/** A quién se le ha comprado más. Agrupa sin importar mayúsculas ni espacios de más. */
export async function spendByVendor(scope: Scope) {
  const key = sql<string>`lower(btrim(${purchases.vendorName}))`;
  return db
    .select({
      vendor: sql<string>`min(btrim(${purchases.vendorName}))`,
      purchases: sql<number>`count(*)::int`,
      totalCents: sql<number>`sum(${purchases.amountCents})::int`,
    })
    .from(purchases)
    .where(
      and(
        scope === null ? undefined : eq(purchases.supplierId, scope),
        sql`nullif(btrim(${purchases.vendorName}), '') is not null`,
      ),
    )
    .groupBy(key)
    .orderBy(desc(sql`sum(${purchases.amountCents})`));
}

/** Las compras a las que una persona puede ligar una prenda suya (más recientes primero). */
export async function purchaseOptions(supplierId: number) {
  return db
    .select({
      id: purchases.id,
      description: purchases.description,
      purchasedOn: purchases.purchasedOn,
    })
    .from(purchases)
    .where(eq(purchases.supplierId, supplierId))
    .orderBy(desc(purchases.purchasedOn), desc(purchases.id))
    .limit(50);
}
