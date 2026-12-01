import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./locale";
import { MESSAGES, type Messages } from "./messages";

export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** Los textos de la interfaz en el idioma elegido, para páginas y Server Actions. */
export async function getMessages(): Promise<Messages> {
  return MESSAGES[await getLocale()];
}

/**
 * Solo desde Server Actions. La cookie es lo que lee cada página; el idioma
 * guardado en el usuario es lo que sobrevive a que Tor Browser la borre.
 */
export async function setLocaleCookie(locale: Locale): Promise<void> {
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
}
