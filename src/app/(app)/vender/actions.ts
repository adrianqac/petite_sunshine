"use server";

import { revalidatePath } from "next/cache";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { z } from "zod";
import { getCurrentSupplier } from "@/lib/auth";
import { getItemByCode } from "@/lib/items";
import { normalizeItemCode } from "@/lib/codes";
import { registerSale, SaleError, formatFolio, groupByCode } from "@/lib/sales";
import { getMessages } from "@/lib/i18n/server";

export type CartLine = {
  itemId: number;
  code: string;
  title: string;
  supplierName: string;
  /** Precio de cada pieza. */
  priceCents: number;
  /** Piezas que se llevan; escanear la misma etiqueta otra vez suma una. */
  quantity: number;
  /** Piezas que había en piso al agregarla: el tope de `quantity`. */
  stock: number;
};

export type LookupResult = { ok: true; line: CartLine } | { ok: false; error: string };

/** Busca una prenda por el código de su etiqueta para meterla al ticket. */
export async function lookupItemAction(rawCode: string): Promise<LookupResult> {
  const t = await getMessages();
  const m = t.sell.lookup;
  if (!(await getCurrentSupplier())) return { ok: false, error: t.common.sessionExpired };

  const code = normalizeItemCode(rawCode);
  if (!code) return { ok: false, error: m.notACode(rawCode) };

  const found = await getItemByCode(code);
  if (!found) return { ok: false, error: m.notFound(code) };

  const { item } = found;
  if (item.status === "sold" || item.stock === 0) return { ok: false, error: m.alreadySold(code) };
  if (item.status !== "available" && item.status !== "reserved") {
    return { ok: false, error: m.marked(code, t.catalog.status[item.status]) };
  }

  return {
    ok: true,
    line: {
      itemId: item.id,
      code: item.code,
      title: item.title,
      supplierName: found.supplierName,
      priceCents: item.listPriceCents,
      quantity: 1,
      stock: item.stock,
    },
  };
}

const checkoutSchema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.number().int().positive(),
        priceCents: z.number().int().min(0),
        quantity: z.number().int().min(1).max(999).default(1),
      }),
    )
    .min(1, "noItems"),
  channel: z.enum(["presencial", "whatsapp", "instagram", "otro"]),
  paymentMethod: z.enum(["efectivo", "transferencia", "tarjeta", "otro"]),
  discountCents: z.number().int().min(0).default(0),
  customerName: z.string().trim().max(120).optional(),
  customerContact: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

export type CheckoutState = {
  error?: string;
  receipt?: {
    saleId: number;
    folio: string;
    totalCents: number;
    lines: { code: string; title: string; supplierName: string; quantity: number; totalCents: number }[];
  };
};

export async function checkoutAction(
  _prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const t = await getMessages();
  const e = t.sell.errors;
  const supplier = await getCurrentSupplier();
  if (!supplier) return { error: t.common.sessionExpired };

  let payload: unknown;
  try {
    payload = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return { error: e.unreadable };
  }

  const parsed = checkoutSchema.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0].message === "noItems" ? e.noItems : e.invalid };

  try {
    const result = await registerSale({
      lines: parsed.data.lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, unitPriceCents: l.priceCents })),
      soldBySupplierId: supplier.id,
      channel: parsed.data.channel,
      paymentMethod: parsed.data.paymentMethod,
      saleDiscountCents: parsed.data.discountCents,
      customerName: parsed.data.customerName || null,
      customerContact: parsed.data.customerContact || null,
      notes: parsed.data.notes || null,
    });

    const owners = await db
      .select({ id: suppliers.id, displayName: suppliers.displayName })
      .from(suppliers)
      .where(inArray(suppliers.id, [...new Set(result.lines.map((l) => l.supplierId))]));
    const supplierNames = new Map(owners.map((o) => [o.id, o.displayName]));

    revalidatePath("/");
    revalidatePath("/inventario");
    revalidatePath("/ventas");
    revalidatePath("/cuentas");

    return {
      receipt: {
        saleId: result.sale.id,
        folio: formatFolio(result.sale.id),
        totalCents: result.sale.totalCents,
        // Las piezas de una misma prenda vuelven a juntarse en una sola línea.
        lines: groupByCode(result.lines).map((g) => ({
          code: g.itemCode,
          title: g.itemTitle,
          supplierName: supplierNames.get(g.supplierId) ?? "",
          quantity: g.quantity,
          totalCents: g.lineTotalCents,
        })),
      },
    };
  } catch (err) {
    if (err instanceof SaleError) {
      return { error: err.code === "notEnoughStock" ? e.notEnoughStock(err.subject, err.available) : e[err.code](err.subject) };
    }
    console.error(err);
    return { error: e.failed };
  }
}
