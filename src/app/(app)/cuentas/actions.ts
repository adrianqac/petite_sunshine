"use server";

import { revalidatePath } from "next/cache";
import { getCurrentSupplier } from "@/lib/auth";
import { createConsignorSettlement } from "@/lib/settlements";
import { getMessages } from "@/lib/i18n/server";

export type PayResult = { ok: true; payoutCents: number; items: number } | { ok: false; error: string };

/**
 * Le paga a un consignante todo lo que se le debe hasta este momento.
 * Cerrar el corte ES entregar el dinero: queda registrado como pagado de una
 * vez, sin un paso aparte. Solo un administrador puede hacerlo.
 */
export async function payConsignorAction(supplierId: number): Promise<PayResult> {
  const m = (await getMessages()).people.pay;
  const supplier = await getCurrentSupplier();
  if (!supplier || supplier.role !== "owner") return { ok: false, error: m.onlyOwner };
  if (!Number.isInteger(supplierId)) return { ok: false, error: m.invalid };

  const result = await createConsignorSettlement(supplierId, new Date());
  // null = otra pestaña (u otro clic) ya lo había pagado: no hay nada pendiente.
  if (!result) return { ok: false, error: m.nothing };

  revalidatePath("/cuentas");
  revalidatePath(`/consignantes/${supplierId}`);
  revalidatePath("/equipo");
  revalidatePath("/");
  return { ok: true, payoutCents: result.settlement.payoutCents, items: result.itemCount };
}
