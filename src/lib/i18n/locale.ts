/**
 * Idioma de la interfaz del personal. Lo que ve la clienta (ticket, etiquetas,
 * ficha para WhatsApp) no pasa por aquí: va siempre en inglés.
 */
export const LOCALES = ["es", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "es";

/** Por navegador: cada tableta o computadora de la tienda recuerda el suyo. */
export const LOCALE_COOKIE = "petite_sunshine_lang";

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

/** Para `toLocaleString`: fechas y números con el formato de cada idioma. */
export function intlLocale(locale: Locale): string {
  return locale === "en" ? "en-US" : "es-MX";
}
