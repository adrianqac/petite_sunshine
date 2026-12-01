"use server";

import { revalidatePath } from "next/cache";
import { getCurrentSupplier } from "@/lib/auth";
import { setConsignmentRate } from "@/lib/settings";

export async function updateConsignmentRateAction(formData: FormData) {
  const current = await getCurrentSupplier();
  if (!current || current.role !== "owner") return;

  const raw = formData.get("consignmentRate");
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 100) return;

  await setConsignmentRate(Math.round(value * 100));
  revalidatePath("/equipo");
}
