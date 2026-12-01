"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { getCurrentSupplier, hashPassword, isValidUsername, normalizeUsername } from "@/lib/auth";
import { isValidPrefix } from "@/lib/codes";
import { getMessages } from "@/lib/i18n/server";
import type { Messages } from "@/lib/i18n/messages";

type PeopleErrors = Messages["people"]["errors"];

/** Los mensajes salen en el idioma de quien llena el formulario. */
const staffSchema = (e: PeopleErrors) =>
  z.object({
    displayName: z.string().trim().min(2, e.name).max(80, e.invalid),
    username: z.string().transform(normalizeUsername).refine(isValidUsername, e.username),
    phone: z.string().trim().max(30, e.invalid).optional(),
    password: z.string().min(8, e.password),
    prefix: z.string().trim().toUpperCase(),
    role: z.enum(["owner", "employee"], e.invalid),
  });

const consignorSchema = (e: PeopleErrors) =>
  z.object({
    displayName: z.string().trim().min(2, e.name).max(80, e.invalid),
    phone: z.string().trim().max(30, e.invalid).optional(),
    prefix: z.string().trim().toUpperCase(),
  });

export type InviteState = { error?: string; created?: string };

/** Los prefijos no se reciclan nunca: son la firma de las prendas ya etiquetadas. */
async function checkPrefix(prefix: string, e: PeopleErrors): Promise<string | null> {
  if (!isValidPrefix(prefix)) return e.prefixInvalid(prefix);
  const [taken] = await db.select().from(suppliers).where(eq(suppliers.codePrefix, prefix));
  return taken ? e.prefixTaken(prefix, taken.displayName) : null;
}

/**
 * Lee un porcentaje del formulario y lo pasa a puntos base. Vacío = null
 * (usar el default del negocio); cualquier otra cosa fuera de 0–100 es error.
 */
function readRate(raw: FormDataEntryValue | null, e: PeopleErrors): { bps: number | null; error?: string } {
  const text = String(raw ?? "").trim();
  if (!text) return { bps: null };
  const value = Number(text.replace(",", "."));
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    return { bps: null, error: e.rate };
  }
  return { bps: Math.round(value * 100) };
}

/** Alta de alguien del personal: entra al sistema con usuario y contraseña. */
export async function inviteStaffAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const t = await getMessages();
  const e = t.people.errors;
  const current = await getCurrentSupplier();
  if (!current || current.role !== "owner") return { error: t.common.noPermission };

  const parsed = staffSchema(e).safeParse({
    displayName: formData.get("displayName"),
    username: formData.get("username"),
    phone: formData.get("phone") || undefined,
    password: formData.get("password"),
    prefix: formData.get("prefix"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { prefix, ...rest } = parsed.data;
  const prefixError = await checkPrefix(prefix, e);
  if (prefixError) return { error: prefixError };

  const [byUsername] = await db.select().from(suppliers).where(eq(suppliers.username, rest.username));
  if (byUsername) return { error: e.usernameTaken(rest.username) };

  await db.insert(suppliers).values({
    displayName: rest.displayName,
    username: rest.username,
    phone: rest.phone ?? null,
    passwordHash: await hashPassword(rest.password),
    codePrefix: prefix,
    role: rest.role,
  });

  revalidatePath("/equipo");
  return { created: `${rest.displayName} (${prefix})` };
}

/** Alta de un consignante: no entra al sistema, solo es dueño de prendas. */
export async function createConsignorAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const t = await getMessages();
  const e = t.people.errors;
  const current = await getCurrentSupplier();
  if (!current || current.role !== "owner") return { error: t.common.noPermission };

  const parsed = consignorSchema(e).safeParse({
    displayName: formData.get("displayName"),
    phone: formData.get("phone") || undefined,
    prefix: formData.get("prefix"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const rate = readRate(formData.get("storeRate"), e);
  if (rate.error) return { error: rate.error };

  const prefixError = await checkPrefix(parsed.data.prefix, e);
  if (prefixError) return { error: prefixError };

  await db.insert(suppliers).values({
    displayName: parsed.data.displayName,
    phone: parsed.data.phone ?? null,
    codePrefix: parsed.data.prefix,
    role: "consignor",
    storeRateBps: rate.bps,
  });

  revalidatePath("/equipo");
  return { created: `${parsed.data.displayName} (${parsed.data.prefix})` };
}

export type ConsignorEditState = { error?: string; saved?: boolean };

/** Cambia nombre, WhatsApp o % de un consignante. El % nuevo solo aplica a ventas nuevas. */
export async function updateConsignorAction(
  _prev: ConsignorEditState,
  formData: FormData,
): Promise<ConsignorEditState> {
  const t = await getMessages();
  const e = t.people.errors;
  const current = await getCurrentSupplier();
  if (!current || current.role !== "owner") return { error: t.common.noPermission };

  const id = Number(formData.get("supplierId"));
  const [target] = await db.select().from(suppliers).where(eq(suppliers.id, id));
  if (!target || target.role !== "consignor") return { error: e.consignorGone };

  const parsed = consignorSchema(e).omit({ prefix: true }).safeParse({
    displayName: formData.get("displayName"),
    phone: formData.get("phone") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const rate = readRate(formData.get("storeRate"), e);
  if (rate.error) return { error: rate.error };

  await db
    .update(suppliers)
    .set({
      displayName: parsed.data.displayName,
      phone: parsed.data.phone ?? null,
      storeRateBps: rate.bps,
      updatedAt: new Date(),
    })
    .where(eq(suppliers.id, id));

  revalidatePath("/equipo");
  revalidatePath(`/consignantes/${id}`);
  return { saved: true };
}

export async function updateSupplierAction(formData: FormData) {
  const current = await getCurrentSupplier();
  if (!current || current.role !== "owner") return;

  const id = Number(formData.get("supplierId"));
  const [target] = await db.select().from(suppliers).where(eq(suppliers.id, id));
  if (!target) return;

  const patch: Partial<typeof suppliers.$inferInsert> = { updatedAt: new Date() };

  const status = formData.get("status");
  if (status === "active" || status === "paused" || status === "left") {
    // Un administrador no puede pausarse a sí mismo y quedarse fuera del sistema.
    if (target.id === current.id) return;
    patch.status = status;
  }

  await db.update(suppliers).set(patch).where(eq(suppliers.id, id));
  revalidatePath("/equipo");
  revalidatePath(`/consignantes/${id}`);
}
