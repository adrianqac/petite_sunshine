"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { items, purchases, reservations, suppliers } from "@/db/schema";
import { getCurrentSupplier } from "@/lib/auth";
import { createItem } from "@/lib/items";
import { parsePriceToCents } from "@/lib/money";
import { PhotoError, savePhoto } from "@/lib/uploads";
import { getMessages } from "@/lib/i18n/server";
import type { Messages } from "@/lib/i18n/messages";
import { CATEGORIES, CONDITIONS, GENDERS, normalizeSize, type Gender } from "@/lib/catalog";

type ItemErrors = Messages["items"]["errors"];

/** Los mensajes salen en el idioma de quien llena el formulario. */
const newItemSchema = (e: ItemErrors) =>
  z.object({
    title: z.string().trim().min(2, e.titleMin).max(120, e.invalid),
    category: z.enum(CATEGORIES, e.invalid),
    gender: z.enum(GENDERS.map((g) => g.value) as [Gender, ...Gender[]], e.gender),
    condition: z.enum(CONDITIONS.map((c) => c.value) as [string, ...string[]], e.invalid),
    size: z.string().trim().max(16, e.invalid).transform(normalizeSize).optional(),
    brand: z.string().trim().max(60, e.invalid).optional(),
    color: z.string().trim().max(40, e.invalid).optional(),
    notes: z.string().trim().max(500, e.invalid).optional(),
  });

/** Lee la compra ligada del formulario y confirma que sea del dueño de la prenda. */
async function readPurchaseId(
  formData: FormData,
  ownerId: number,
  e: ItemErrors,
): Promise<{ purchaseId: number | null; error?: string }> {
  const raw = String(formData.get("purchaseId") ?? "").trim();
  if (!raw) return { purchaseId: null };
  const id = Number(raw);
  const [row] = await db.select().from(purchases).where(eq(purchases.id, id));
  if (!row) return { purchaseId: null, error: e.purchaseGone };
  if (row.supplierId !== ownerId) {
    return { purchaseId: null, error: e.purchaseOther };
  }
  return { purchaseId: id };
}

export type NewItemState = { error?: string; createdCode?: string };

export async function createItemAction(
  _prev: NewItemState,
  formData: FormData,
): Promise<NewItemState> {
  const t = await getMessages();
  const e = t.items.errors;
  const supplier = await getCurrentSupplier();
  if (!supplier) return { error: t.common.sessionExpired };

  const parsed = newItemSchema(e).safeParse({
    title: formData.get("title"),
    category: formData.get("category"),
    gender: formData.get("gender"),
    condition: formData.get("condition"),
    size: formData.get("size") || undefined,
    brand: formData.get("brand") || undefined,
    color: formData.get("color") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const listPriceCents = parsePriceToCents(String(formData.get("price") ?? ""));
  if (listPriceCents === null || listPriceCents === 0) {
    return { error: e.price };
  }
  const rawCost = String(formData.get("cost") ?? "").trim();
  const costCents = rawCost ? parsePriceToCents(rawCost) : null;
  if (rawCost && costCents === null) return { error: e.cost };

  // La prenda es de un consignante activo o, como stock propio, de un
  // administrador. Nunca de un empleado: él solo atiende.
  const requested = Number(formData.get("supplierId"));
  if (!Number.isInteger(requested) || requested <= 0) return { error: e.chooseOwner };
  const [owner] = await db
    .select()
    .from(suppliers)
    .where(
      and(
        eq(suppliers.id, requested),
        eq(suppliers.status, "active"),
        inArray(suppliers.role, ["consignor", "owner"]),
      ),
    );
  if (!owner) return { error: e.ownerInvalid };
  const ownerId = owner.id;

  const linked = await readPurchaseId(formData, ownerId, e);
  if (linked.error) return { error: linked.error };

  let photoPaths: string[] = [];
  try {
    const photos = formData.getAll("fotos").filter((f): f is File => f instanceof File && f.size > 0);
    photoPaths = await Promise.all(photos.slice(0, 4).map(savePhoto));
  } catch (err) {
    if (err instanceof PhotoError) return { error: err.reason === "format" ? e.photoFormat : e.photoSize };
    console.error(err);
    return { error: e.photoSave };
  }

  const item = await createItem({
    supplierId: ownerId,
    title: parsed.data.title,
    category: parsed.data.category,
    gender: parsed.data.gender,
    condition: parsed.data.condition as (typeof items.$inferInsert)["condition"],
    size: parsed.data.size,
    brand: parsed.data.brand,
    color: parsed.data.color,
    notes: parsed.data.notes,
    listPriceCents,
    costCents,
    purchaseId: linked.purchaseId,
    photoPaths,
  });

  revalidatePath("/inventario");
  revalidatePath("/");
  return { createdCode: item.code };
}

/** Cancela un apartado: cualquiera puede hacerlo, es deshacer la misma acción de apartar. */
export async function cancelReservationAction(formData: FormData) {
  const supplier = await getCurrentSupplier();
  if (!supplier) return;

  const itemId = Number(formData.get("itemId"));
  const [item] = await db.select().from(items).where(eq(items.id, itemId));
  if (!item || item.status !== "reserved") return;

  await db.update(items).set({ status: "available", updatedAt: new Date() }).where(eq(items.id, itemId));
  await db
    .update(reservations)
    .set({ status: "cancelled" })
    .where(and(eq(reservations.itemId, itemId), eq(reservations.status, "active")));

  revalidatePath(`/prenda/${item.code}`);
  revalidatePath("/inventario");
}

export async function reserveItemAction(formData: FormData) {
  const supplier = await getCurrentSupplier();
  if (!supplier) return;

  const itemId = Number(formData.get("itemId"));
  const customerName = String(formData.get("customerName") ?? "").trim();
  const customerContact = String(formData.get("customerContact") ?? "").trim();
  const days = Math.min(30, Math.max(1, Number(formData.get("days") ?? 3)));
  if (!customerName) return;

  const [item] = await db.select().from(items).where(eq(items.id, itemId));
  if (!item || item.status !== "available") return;
  // Cualquiera puede apartar, igual que cualquiera puede vender: es parte de
  // atender el piso, no de administrar el inventario.

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + days);

  await db.transaction(async (tx) => {
    await tx.insert(reservations).values({
      itemId,
      customerName,
      customerContact: customerContact || null,
      expiresAt,
      createdBySupplierId: supplier.id,
    });
    await tx
      .update(items)
      .set({ status: "reserved", updatedAt: new Date() })
      .where(eq(items.id, itemId));
  });

  revalidatePath(`/prenda/${item.code}`);
  revalidatePath("/inventario");
}

const editItemSchema = (e: ItemErrors) => newItemSchema(e).partial({ size: true, brand: true, color: true, notes: true });

export type EditItemState = { error?: string; saved?: boolean };

export async function updateItemAction(
  _prev: EditItemState,
  formData: FormData,
): Promise<EditItemState> {
  const t = await getMessages();
  const e = t.items.errors;
  const supplier = await getCurrentSupplier();
  if (!supplier) return { error: t.common.sessionExpired };

  const itemId = Number(formData.get("itemId"));
  const [item] = await db.select().from(items).where(eq(items.id, itemId));
  if (!item) return { error: e.itemGone };

  const parsed = editItemSchema(e).safeParse({
    title: formData.get("title"),
    category: formData.get("category"),
    gender: formData.get("gender"),
    condition: formData.get("condition"),
    size: formData.get("size") || undefined,
    brand: formData.get("brand") || undefined,
    color: formData.get("color") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const listPriceCents = parsePriceToCents(String(formData.get("price") ?? ""));
  if (listPriceCents === null || listPriceCents === 0) {
    return { error: e.price };
  }
  const rawCost = String(formData.get("cost") ?? "").trim();
  const costCents = rawCost ? parsePriceToCents(rawCost) : null;
  if (rawCost && costCents === null) return { error: e.cost };

  const linked = await readPurchaseId(formData, item.supplierId, e);
  if (linked.error) return { error: linked.error };

  await db
    .update(items)
    .set({
      title: parsed.data.title,
      category: parsed.data.category,
      gender: parsed.data.gender,
      condition: parsed.data.condition as (typeof items.$inferInsert)["condition"],
      size: parsed.data.size ?? null,
      brand: parsed.data.brand ?? null,
      color: parsed.data.color ?? null,
      notes: parsed.data.notes ?? null,
      listPriceCents,
      costCents,
      purchaseId: linked.purchaseId,
      updatedAt: new Date(),
    })
    .where(eq(items.id, itemId));

  revalidatePath(`/prenda/${item.code}`);
  revalidatePath("/inventario");
  revalidatePath("/compras");
  revalidatePath("/reportes");
  return { saved: true };
}
