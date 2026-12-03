import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { items, itemPhotos, suppliers, reservations } from "@/db/schema";
import { allocateItemCode, allocateItemCodeBlock, normalizeItemCode } from "./codes";
import type { ImportRow } from "./import-items";

export type NewItemInput = {
  supplierId: number;
  title: string;
  category: string;
  gender: (typeof items.$inferInsert)["gender"];
  listPriceCents: number;
  /** Piezas idénticas bajo el mismo código. Por defecto, 1. */
  quantity?: number;
  size?: string | null;
  brand?: string | null;
  color?: string | null;
  condition?: (typeof items.$inferInsert)["condition"];
  costCents?: number | null;
  purchaseId?: number | null;
  notes?: string | null;
  photoPaths?: string[];
};

export type InventoryOwner = { id: number; displayName: string; codePrefix: string; role: "owner" | "employee" | "consignor" };

/**
 * Quién puede ser dueño de una prenda: los consignantes activos y, como stock
 * propio de la tienda, los administradores. Consignantes primero: son el caso normal.
 */
export async function inventoryOwners(): Promise<InventoryOwner[]> {
  const rows = await db
    .select({ id: suppliers.id, displayName: suppliers.displayName, codePrefix: suppliers.codePrefix, role: suppliers.role })
    .from(suppliers)
    .where(and(eq(suppliers.status, "active"), inArray(suppliers.role, ["consignor", "owner"])))
    .orderBy(asc(suppliers.displayName));
  return [...rows.filter((r) => r.role === "consignor"), ...rows.filter((r) => r.role === "owner")];
}

/** Da de alta una prenda y le asigna su código en la misma transacción. */
export async function createItem(input: NewItemInput) {
  return db.transaction(async (tx) => {
    const code = await allocateItemCode(tx, input.supplierId);
    const [item] = await tx
      .insert(items)
      .values({
        code,
        supplierId: input.supplierId,
        title: input.title.trim(),
        category: input.category,
        gender: input.gender,
        size: input.size?.trim() || null,
        brand: input.brand?.trim() || null,
        color: input.color?.trim() || null,
        condition: input.condition ?? "muy_bueno",
        listPriceCents: input.listPriceCents,
        quantity: input.quantity ?? 1,
        stock: input.quantity ?? 1,
        costCents: input.costCents ?? null,
        purchaseId: input.purchaseId ?? null,
        notes: input.notes?.trim() || null,
      })
      .returning();

    if (input.photoPaths?.length) {
      await tx.insert(itemPhotos).values(
        input.photoPaths.map((path, position) => ({ itemId: item.id, path, position })),
      );
    }
    return item;
  });
}

/**
 * Inserta las prendas de una carga masiva en una sola transacción: o entran
 * todas o no entra ninguna. Los códigos se reservan por dueño en bloque y se
 * reparten en el orden del archivo. Devuelve código y título de cada prenda.
 */
export async function importItems(rows: ImportRow[]) {
  return db.transaction(async (tx) => {
    const bySupplier = new Map<number, ImportRow[]>();
    for (const r of rows) bySupplier.set(r.supplierId, [...(bySupplier.get(r.supplierId) ?? []), r]);

    const created: { line: number; code: string; title: string; supplierId: number }[] = [];
    // Se procesa por dueño en orden de id para que dos cargas simultáneas tomen los locks en el mismo orden.
    for (const supplierId of [...bySupplier.keys()].sort((a, b) => a - b)) {
      const group = bySupplier.get(supplierId)!;
      const codes = await allocateItemCodeBlock(tx, supplierId, group.length);
      await tx.insert(items).values(
        group.map((r, i) => ({
          code: codes[i],
          supplierId,
          title: r.title,
          category: r.category,
          gender: r.gender as (typeof items.$inferInsert)["gender"],
          condition: r.condition as (typeof items.$inferInsert)["condition"],
          size: r.size,
          brand: r.brand,
          color: r.color,
          listPriceCents: r.priceCents,
          quantity: r.quantity,
          stock: r.quantity,
          costCents: r.costCents,
          notes: r.notes,
        })),
      );
      group.forEach((r, i) => created.push({ line: r.line, code: codes[i], title: r.title, supplierId }));
    }
    return created.sort((a, b) => a.line - b.line);
  });
}

/** Prendas que ya existen y se parecen a las de una carga, para avisar de posibles repetidas. */
export async function existingItemsFor(supplierIds: number[]) {
  if (supplierIds.length === 0) return [];
  return db
    .select({
      supplierId: items.supplierId,
      title: items.title,
      size: items.size,
      brand: items.brand,
      priceCents: items.listPriceCents,
    })
    .from(items)
    .where(inArray(items.supplierId, supplierIds));
}

export type ItemFilters = {
  /** null = todo el inventario; un número = solo lo de ese dueño. */
  supplierId: number | null;
  status?: string[];
  category?: string;
  gender?: string;
  /** Códigos exactos (ya normalizados). */
  codes?: string[];
  search?: string;
  limit?: number;
  offset?: number;
};

/**
 * Búsqueda del inventario. Si el texto tecleado se parece a un código de
 * etiqueta lo busca como código exacto; si no, busca por título, marca y color.
 */
export async function listItems(filters: ItemFilters) {
  const conds: SQL[] = [];
  if (filters.supplierId !== null) conds.push(eq(items.supplierId, filters.supplierId));
  if (filters.status?.length) {
    conds.push(inArray(items.status, filters.status as (typeof items.$inferSelect)["status"][]));
  }
  if (filters.category) conds.push(eq(items.category, filters.category));
  if (filters.codes?.length) conds.push(inArray(items.code, filters.codes));
  if (filters.gender === "mujer" || filters.gender === "hombre") conds.push(eq(items.gender, filters.gender));

  const search = filters.search?.trim();
  if (search) {
    const asCode = normalizeItemCode(search);
    const like = `%${search}%`;
    const textMatch = or(
      ilike(items.title, like),
      ilike(items.brand, like),
      ilike(items.color, like),
      ilike(items.code, like),
    )!;
    conds.push(asCode ? or(eq(items.code, asCode), textMatch)! : textMatch);
  }

  const rows = await db
    .select({
      item: items,
      supplierName: suppliers.displayName,
      supplierPrefix: suppliers.codePrefix,
      photo: sql<string | null>`(
        select p.path from ${itemPhotos} p
        where p.item_id = ${items.id}
        order by p.position asc limit 1
      )`,
    })
    .from(items)
    .innerJoin(suppliers, eq(suppliers.id, items.supplierId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(items.createdAt))
    .limit(filters.limit ?? 60)
    .offset(filters.offset ?? 0);

  return rows;
}

export async function getItemByCode(code: string) {
  const canonical = normalizeItemCode(code);
  if (!canonical) return null;
  const [row] = await db
    .select({ item: items, supplierName: suppliers.displayName })
    .from(items)
    .innerJoin(suppliers, eq(suppliers.id, items.supplierId))
    .where(eq(items.code, canonical));
  return row ?? null;
}

export async function getItemDetail(id: number) {
  const [row] = await db
    .select({
      item: items,
      supplierName: suppliers.displayName,
    })
    .from(items)
    .innerJoin(suppliers, eq(suppliers.id, items.supplierId))
    .where(eq(items.id, id));
  if (!row) return null;

  const photos = await db
    .select()
    .from(itemPhotos)
    .where(eq(itemPhotos.itemId, id))
    .orderBy(itemPhotos.position);

  const [reservation] = await db
    .select()
    .from(reservations)
    .where(and(eq(reservations.itemId, id), eq(reservations.status, "active")))
    .orderBy(desc(reservations.createdAt))
    .limit(1);

  return { ...row, photos, reservation: reservation ?? null };
}

/**
 * Resumen del inventario para el tablero: cuántas piezas y cuánto valen. Cuenta
 * piezas, no códigos: 10 orejeras con una etiqueta son 10 en piso. "Vendidas"
 * incluye las piezas ya vendidas de prendas que todavía tienen existencias.
 */
export async function inventorySummary(supplierId: number | null) {
  const rows = await db
    .select({
      status: items.status,
      count: sql<number>`coalesce(sum(${items.stock}), 0)::int`,
      valueCents: sql<number>`coalesce(sum(${items.listPriceCents} * ${items.stock}), 0)::int`,
      soldCount: sql<number>`coalesce(sum(${items.quantity} - ${items.stock}), 0)::int`,
      soldValueCents: sql<number>`coalesce(sum(${items.listPriceCents} * (${items.quantity} - ${items.stock})), 0)::int`,
    })
    .from(items)
    .where(supplierId === null ? undefined : eq(items.supplierId, supplierId))
    .groupBy(items.status);

  const byStatus = Object.fromEntries(rows.map((r) => [r.status, r]));
  const onFloor = (r?: (typeof rows)[number]) => ({ count: r?.count ?? 0, valueCents: r?.valueCents ?? 0 });
  return {
    available: onFloor(byStatus.available),
    reserved: onFloor(byStatus.reserved),
    sold: {
      count: rows.reduce((a, r) => a + r.soldCount, 0),
      valueCents: rows.reduce((a, r) => a + r.soldValueCents, 0),
    },
  };
}

/**
 * Si la prenda ya se vendió, el renglón de venta con el que se liquidó. En una
 * prenda con varias piezas hay un renglón por pieza: devuelve el más reciente.
 */
export async function getSaleForItem(itemId: number) {
  const { saleItems, sales } = await import("@/db/schema");
  const [row] = await db
    .select({ line: saleItems, sale: sales })
    .from(saleItems)
    .innerJoin(sales, eq(sales.id, saleItems.saleId))
    .where(eq(saleItems.itemId, itemId))
    .orderBy(desc(saleItems.soldAt), desc(saleItems.id))
    .limit(1);
  return row ?? null;
}
