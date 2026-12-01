"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { purchases, suppliers } from "@/db/schema";
import { getCurrentSupplier } from "@/lib/auth";
import { parsePriceToCents } from "@/lib/money";
import { createPurchase } from "@/lib/purchases";
import { getMessages } from "@/lib/i18n/server";
import type { Messages } from "@/lib/i18n/messages";

/** Los mensajes salen en el idioma de quien llena el formulario. */
const purchaseSchema = (e: Messages["admin"]["purchaseErrors"]) =>
  z.object({
    description: z.string().trim().min(2, e.description).max(160, e.invalid),
    vendorName: z.string().trim().max(120, e.invalid).optional(),
    purchasedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, e.date),
    notes: z.string().trim().max(500, e.invalid).optional(),
  });

export type PurchaseState = { error?: string; created?: string };

export async function createPurchaseAction(
  _prev: PurchaseState,
  formData: FormData,
): Promise<PurchaseState> {
  const t = await getMessages();
  const e = t.admin.purchaseErrors;
  const supplier = await getCurrentSupplier();
  if (!supplier) return { error: t.common.sessionExpired };
  // Las compras son inversión de la tienda en stock propio: solo administradores.
  if (supplier.role !== "owner") return { error: t.common.noPermission };

  const parsed = purchaseSchema(e).safeParse({
    description: formData.get("description"),
    vendorName: formData.get("vendorName") || undefined,
    purchasedOn: formData.get("purchasedOn"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const amountCents = parsePriceToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents === 0) return { error: e.amount };

  // Se puede registrar a nombre de otro administrador, el que puso el dinero.
  let investorId = supplier.id;
  const requested = Number(formData.get("supplierId") ?? supplier.id);
  if (requested !== supplier.id) {
    const [target] = await db.select().from(suppliers).where(eq(suppliers.id, requested));
    if (!target || target.role !== "owner") return { error: e.investor };
    investorId = target.id;
  }

  const row = await createPurchase({
    supplierId: investorId,
    createdBySupplierId: supplier.id,
    description: parsed.data.description,
    vendorName: parsed.data.vendorName,
    amountCents,
    purchasedOn: parsed.data.purchasedOn,
    isInitial: formData.get("isInitial") === "on",
    notes: parsed.data.notes,
  });

  revalidatePath("/compras");
  revalidatePath("/reportes");
  return { created: row.description };
}

export async function deletePurchaseAction(formData: FormData) {
  const supplier = await getCurrentSupplier();
  if (!supplier || supplier.role !== "owner") return;

  const id = Number(formData.get("purchaseId"));
  const [row] = await db.select().from(purchases).where(eq(purchases.id, id));
  if (!row) return;

  // Las prendas ligadas quedan sueltas (on delete set null) y su costo vuelve a contar solo.
  await db.delete(purchases).where(eq(purchases.id, id));

  revalidatePath("/compras");
  revalidatePath("/reportes");
}
