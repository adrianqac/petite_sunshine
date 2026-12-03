import { alias } from "drizzle-orm/pg-core";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { items, purchases, saleItems, sales, suppliers } from "@/db/schema";

const seller = alias(suppliers, "seller");
import { dayKey } from "./dates";

/**
 * `scope`: un supplierId = solo lo de ese dueño; `null` = la tienda, es decir
 * su stock propio más la parte que deja cada prenda en consignación. Lo que le
 * toca a cada consignante es suyo, no de la tienda, y no entra en esas cifras.
 */
export type Scope = number | null;

export type ReportLine = {
  saleId: number;
  soldAt: Date;
  lineTotalCents: number;
  commissionCents: number;
  payoutCents: number;
  supplierRole: "owner" | "employee" | "consignor";
  /** Solo importa en ventas del modelo anterior, donde quien cobraba se quedaba comisión. */
  sellerRole: "owner" | "employee" | "consignor";
  sellerCommissionCents: number;
  category: string;
  gender: string;
  brand: string | null;
  channel: string;
  paymentMethod: string;
  customerName: string | null;
  customerContact: string | null;
};

/**
 * Lo que de verdad le queda a la tienda (o al dueño) de un renglón vendido.
 *
 * En la vista de la tienda: su parte (`commissionCents`) siempre se queda. En
 * ventas nuevas eso ya lo es todo — el stock propio se registra al 100 % para
 * la tienda y `sellerCommissionCents` es 0. Las otras dos sumas solo mueven
 * renglones del modelo anterior: el pago de una prenda de socio se quedaba en
 * el negocio, y la comisión por vender ajeno se quedaba si la cobró un socio.
 */
export function keptCents(line: ReportLine, scope: Scope): number {
  if (scope !== null) return line.payoutCents;
  return (
    line.commissionCents +
    (line.supplierRole === "owner" ? line.payoutCents : 0) +
    (line.sellerRole === "owner" ? line.sellerCommissionCents : 0)
  );
}

type Bucket = { key: string; label: string; items: number; grossCents: number };

function bump(map: Map<string, Bucket>, key: string, label: string, cents: number) {
  const b = map.get(key) ?? { key, label, items: 0, grossCents: 0 };
  b.items += 1;
  b.grossCents += cents;
  map.set(key, b);
}

const byMostSold = (a: Bucket, b: Bucket) => b.items - a.items || b.grossCents - a.grossCents;

/** Clave estable de cliente: "  ana  Pérez" y "Ana Pérez" son la misma persona. */
export function customerKey(name: string | null): string | null {
  const k = name?.trim().replace(/\s+/g, " ").toLowerCase();
  return k ? k : null;
}

export function aggregateSales(lines: ReportLine[], scope: Scope) {
  const tickets = new Set<number>();
  let grossCents = 0;
  let commissionCents = 0;
  let keptTotal = 0;

  const days = new Map<string, { key: string; items: number; grossCents: number; tickets: Set<number> }>();
  const categories = new Map<string, Bucket>();
  const genders = new Map<string, Bucket>();
  const brands = new Map<string, Bucket>();
  const channels = new Map<string, Bucket>();
  const payments = new Map<string, Bucket>();
  const customers = new Map<
    string,
    { key: string; name: string; contact: string | null; tickets: Set<number>; items: number; grossCents: number; last: Date }
  >();
  const walkIn = { items: 0, grossCents: 0 };

  for (const l of lines) {
    tickets.add(l.saleId);
    grossCents += l.lineTotalCents;
    commissionCents += l.commissionCents;
    keptTotal += keptCents(l, scope);

    const dk = dayKey(l.soldAt);
    const day = days.get(dk) ?? { key: dk, items: 0, grossCents: 0, tickets: new Set<number>() };
    day.items += 1;
    day.grossCents += l.lineTotalCents;
    day.tickets.add(l.saleId);
    days.set(dk, day);

    bump(categories, l.category, l.category, l.lineTotalCents);
    bump(genders, l.gender, l.gender, l.lineTotalCents);
    bump(brands, l.brand?.trim().toLowerCase() || "", l.brand?.trim() || "Sin marca", l.lineTotalCents);
    bump(channels, l.channel, l.channel, l.lineTotalCents);
    bump(payments, l.paymentMethod, l.paymentMethod, l.lineTotalCents);

    const ck = customerKey(l.customerName);
    if (!ck) {
      walkIn.items += 1;
      walkIn.grossCents += l.lineTotalCents;
    } else {
      const c = customers.get(ck) ?? {
        key: ck,
        name: l.customerName!.trim().replace(/\s+/g, " "),
        contact: null,
        tickets: new Set<number>(),
        items: 0,
        grossCents: 0,
        last: l.soldAt,
      };
      c.tickets.add(l.saleId);
      c.items += 1;
      c.grossCents += l.lineTotalCents;
      if (l.soldAt >= c.last) {
        c.last = l.soldAt;
        c.contact = l.customerContact?.trim() || c.contact;
      }
      customers.set(ck, c);
    }
  }

  return {
    itemsSold: lines.length,
    tickets: tickets.size,
    grossCents,
    commissionCents,
    /** Lo que entra al negocio o a la persona después de comisiones. */
    keptCents: keptTotal,
    avgTicketCents: tickets.size ? Math.round(grossCents / tickets.size) : 0,
    byDay: [...days.values()]
      .map((d) => ({ key: d.key, items: d.items, grossCents: d.grossCents, tickets: d.tickets.size }))
      .sort((a, b) => (a.key < b.key ? 1 : -1)),
    // Casi toda prenda es única, así que "más vendido" tiene sentido por tipo y marca, no por pieza.
    byCategory: [...categories.values()].sort(byMostSold),
    byGender: [...genders.values()].sort(byMostSold),
    byBrand: [...brands.values()].filter((b) => b.key !== "").sort(byMostSold),
    unbranded: brands.get("") ?? null,
    byChannel: [...channels.values()].sort(byMostSold),
    byPayment: [...payments.values()].sort(byMostSold),
    byCustomer: [...customers.values()]
      .map((c) => ({ ...c, tickets: c.tickets.size }))
      .sort((a, b) => b.grossCents - a.grossCents),
    walkIn,
  };
}

/** Renglones vendidos en el periodo, con lo necesario para todos los reportes. */
export async function reportLines(scope: Scope, from: Date, to: Date): Promise<ReportLine[]> {
  const rows = await db
    .select({
      saleId: saleItems.saleId,
      soldAt: saleItems.soldAt,
      lineTotalCents: saleItems.lineTotalCents,
      commissionCents: saleItems.commissionCents,
      payoutCents: saleItems.payoutCents,
      supplierRole: suppliers.role,
      sellerRole: seller.role,
      sellerCommissionCents: saleItems.sellerCommissionCents,
      category: items.category,
      gender: items.gender,
      brand: items.brand,
      channel: sales.channel,
      paymentMethod: sales.paymentMethod,
      customerName: sales.customerName,
      customerContact: sales.customerContact,
    })
    .from(saleItems)
    .innerJoin(sales, eq(sales.id, saleItems.saleId))
    .innerJoin(items, eq(items.id, saleItems.itemId))
    .innerJoin(suppliers, eq(suppliers.id, saleItems.supplierId))
    .innerJoin(seller, eq(seller.id, sales.soldBySupplierId))
    .where(
      and(
        scope === null ? undefined : eq(saleItems.supplierId, scope),
        gte(saleItems.soldAt, from),
        lte(saleItems.soldAt, to),
      ),
    );
  return rows;
}

/** Quién cuenta como "dueño de la inversión" según el alcance del reporte. */
function investorFilter(col: typeof purchases.supplierId | typeof items.supplierId, scope: Scope) {
  return scope === null
    ? inArray(col, db.select({ id: suppliers.id }).from(suppliers).where(eq(suppliers.role, "owner")))
    : eq(col, scope);
}

/**
 * Cuánto se ha puesto de dinero. Cuenta las compras registradas más el costo de
 * las prendas sueltas (sin compra ligada); el costo de una prenda ligada a una
 * compra ya está dentro de esa compra y no se suma dos veces.
 */
export async function investment(scope: Scope, from?: Date, to?: Date) {
  const fromDay = from ? dayKey(from) : undefined;
  const toDay = to ? dayKey(to) : undefined;

  const [purchaseRow] = await db
    .select({
      total: sql<number>`coalesce(sum(${purchases.amountCents}), 0)::int`,
      initial: sql<number>`coalesce(sum(${purchases.amountCents}) filter (where ${purchases.isInitial}), 0)::int`,
    })
    .from(purchases)
    .where(
      and(
        investorFilter(purchases.supplierId, scope),
        fromDay ? gte(purchases.purchasedOn, fromDay) : undefined,
        toDay ? lte(purchases.purchasedOn, toDay) : undefined,
      ),
    );

  const [looseRow] = await db
    // El costo es por pieza: cuentan todas las que entraron, vendidas o no.
    .select({ total: sql<number>`coalesce(sum(${items.costCents} * ${items.quantity}), 0)::int` })
    .from(items)
    .where(
      and(
        investorFilter(items.supplierId, scope),
        isNull(items.purchaseId),
        from ? gte(items.createdAt, from) : undefined,
        to ? lte(items.createdAt, to) : undefined,
      ),
    );

  const purchasesCents = purchaseRow?.total ?? 0;
  const looseCents = looseRow?.total ?? 0;
  return {
    purchasesCents,
    initialCents: purchaseRow?.initial ?? 0,
    looseCostCents: looseCents,
    totalCents: purchasesCents + looseCents,
  };
}

/** Rango que cubre "desde siempre": de la fecha 0 a mañana, por si el reloj del servidor anda distinto. */
function allTimeRange(): { from: Date; to: Date } {
  return { from: new Date(0), to: new Date(Date.now() + 86_400_000) };
}

/** Lo que ha entrado desde siempre (todas las ventas, sin filtro de fechas). */
export async function recoveredAllTime(scope: Scope): Promise<number> {
  const { from, to } = allTimeRange();
  const lines = await reportLines(scope, from, to);
  return lines.reduce((a, l) => a + keptCents(l, scope), 0);
}

/** Piezas y valor a precio de lista de lo que sigue en el piso (disponible o apartado). */
export async function stockToSell(scope: Scope) {
  const [row] = await db
    .select({
      count: sql<number>`coalesce(sum(${items.stock}), 0)::int`,
      valueCents: sql<number>`coalesce(sum(${items.listPriceCents} * ${items.stock}), 0)::int`,
    })
    .from(items)
    .where(and(investorFilter(items.supplierId, scope), inArray(items.status, ["available", "reserved"])));
  return row ?? { count: 0, valueCents: 0 };
}

export function recoveryProgress(investedCents: number, recoveredCents: number) {
  return {
    /** Positivo = ya hay ganancia; negativo = todavía falta recuperar. */
    profitCents: recoveredCents - investedCents,
    /** null cuando no hay inversión registrada: no hay contra qué comparar. */
    recoveredPct: investedCents > 0 ? Math.round((recoveredCents / investedCents) * 100) : null,
  };
}
