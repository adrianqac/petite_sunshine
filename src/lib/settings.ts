import { eq } from "drizzle-orm";
import { db } from "@/db";
import { businessSettings } from "@/db/schema";
import type { DbOrTx } from "@/db";

const ROW_ID = 1;

/** Configuración del negocio. Si nunca se ha guardado nada, regresa los valores por defecto sin tocar la base. */
export async function getBusinessSettings(tx: DbOrTx = db) {
  const [row] = await tx.select().from(businessSettings).where(eq(businessSettings.id, ROW_ID));
  return row ?? { id: ROW_ID, consignmentRateBps: 4000, updatedAt: new Date() };
}

/** Cambia el % default de la tienda. Solo aplica a ventas nuevas: las hechas ya lo congelaron. */
export async function setConsignmentRate(rateBps: number) {
  await db
    .insert(businessSettings)
    .values({ id: ROW_ID, consignmentRateBps: rateBps })
    .onConflictDoUpdate({
      target: businessSettings.id,
      set: { consignmentRateBps: rateBps, updatedAt: new Date() },
    });
}
