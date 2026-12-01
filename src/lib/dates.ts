/** Rangos de fecha para los cortes. Todo en hora local del negocio. */

import { MESSAGES } from "./i18n/messages";
import { DEFAULT_LOCALE, intlLocale, type Locale } from "./i18n/locale";

export function monthRange(ref = new Date(), locale: Locale = DEFAULT_LOCALE): { from: Date; to: Date; label: string } {
  const from = new Date(ref.getFullYear(), ref.getMonth(), 1, 0, 0, 0, 0);
  const to = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59, 999);
  return {
    from,
    to,
    label: from.toLocaleDateString(intlLocale(locale), { month: "long", year: "numeric" }),
  };
}

export function dayRange(ref = new Date()): { from: Date; to: Date } {
  const from = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 0, 0, 0, 0);
  const to = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 23, 59, 59, 999);
  return { from, to };
}

export function formatDate(d: Date, locale: Locale = DEFAULT_LOCALE): string {
  return d.toLocaleDateString(intlLocale(locale), { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(d: Date, locale: Locale = DEFAULT_LOCALE): string {
  return d.toLocaleString(intlLocale(locale), {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Los nombres de cada periodo están en `messages.common.periods`. */
export const PERIODS = ["hoy", "semana", "mes", "todo"] as const;

export type PeriodKey = (typeof PERIODS)[number];

/** Traduce el `?periodo=` de la URL a un rango. Lo desconocido cae en el mes actual. */
export function resolvePeriod(
  raw: unknown,
  ref = new Date(),
  locale: Locale = DEFAULT_LOCALE,
): { key: PeriodKey; from: Date; to: Date; label: string } {
  const key = PERIODS.find((p) => p === raw) ?? "mes";
  const labels = MESSAGES[locale].common.periodLabels;
  if (key === "hoy") {
    return { key, ...dayRange(ref), label: labels.hoy };
  }
  if (key === "semana") {
    // Semana que empieza en lunes, como se cuentan en el negocio.
    const back = (ref.getDay() + 6) % 7;
    const from = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - back, 0, 0, 0, 0);
    const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6, 23, 59, 59, 999);
    return { key, from, to, label: labels.semana };
  }
  if (key === "todo") {
    return { key, from: new Date(0), to: new Date(ref.getFullYear() + 1, 0, 1), label: labels.todo };
  }
  const m = monthRange(ref, locale);
  return { key, from: m.from, to: m.to, label: m.label };
}

/** "YYYY-MM-DD" en hora local. Sirve de llave para agrupar por día y para `<input type="date">`. */
export function dayKey(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Un `date` de Postgres ("2026-09-18") mostrado sin que la zona horaria lo corra un día. */
export function formatDayKey(key: string, locale: Locale = DEFAULT_LOCALE): string {
  const [y, m, d] = key.split("-").map(Number);
  return formatDate(new Date(y, m - 1, d), locale);
}
