"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { getCurrentSupplier, hashPassword, verifyLogin } from "@/lib/auth";
import { getMessages } from "@/lib/i18n/server";

export type PasswordState = { error?: string; saved?: boolean };

export async function changePasswordAction(
  _prev: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  const t = await getMessages();
  const m = t.admin.profile;
  const supplier = await getCurrentSupplier();
  if (!supplier) return { error: t.common.sessionExpired };

  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");

  if (next.length < 8) return { error: m.tooShort };
  if (!supplier.username || !(await verifyLogin(supplier.username, current))) {
    return { error: m.wrongCurrent };
  }

  await db
    .update(suppliers)
    .set({ passwordHash: await hashPassword(next), updatedAt: new Date() })
    .where(eq(suppliers.id, supplier.id));

  return { saved: true };
}
