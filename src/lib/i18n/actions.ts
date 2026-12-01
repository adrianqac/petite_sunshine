"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { getCurrentSupplier } from "@/lib/auth";
import { isLocale } from "./locale";
import { setLocaleCookie } from "./server";

/**
 * Cambia el idioma de este navegador y, con sesión abierta, lo guarda en el
 * usuario para que se aplique en su siguiente inicio de sesión aunque sea en
 * otro navegador. Se usa desde un <form>: funciona aun sin JavaScript.
 */
export async function setLocaleAction(formData: FormData): Promise<void> {
  const locale = formData.get("locale");
  if (!isLocale(locale)) return;
  await setLocaleCookie(locale);
  const supplier = await getCurrentSupplier();
  if (supplier) await db.update(suppliers).set({ locale }).where(eq(suppliers.id, supplier.id));
}
