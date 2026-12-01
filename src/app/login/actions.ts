"use server";

import { redirect } from "next/navigation";
import { createSession, destroySession, verifyLogin } from "@/lib/auth";
import { getMessages, setLocaleCookie } from "@/lib/i18n/server";
import { isLocale } from "@/lib/i18n/locale";

export type LoginState = { error?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");

  const t = (await getMessages()).app.login;

  if (!username.trim() || !password) return { error: t.missing };

  const supplier = await verifyLogin(username, password);
  if (!supplier) return { error: t.wrong };
  if (supplier.status === "paused") return { error: t.paused };

  await createSession(supplier);
  // El idioma que eligió la última vez, aunque este navegador no lo recuerde.
  if (isLocale(supplier.locale)) await setLocaleCookie(supplier.locale);
  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/** La llama `IdleLogout` cuando la pantalla lleva demasiado tiempo sin que nadie la toque. */
export async function idleLogoutAction() {
  await destroySession();
  redirect("/login?motivo=inactividad");
}
