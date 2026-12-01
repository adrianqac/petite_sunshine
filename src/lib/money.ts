/** Todo el dinero vive en centavos enteros. Nada de floats en la contabilidad. */

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
});

export function formatMoney(cents: number): string {
  return mxn.format(cents / 100);
}

/** Versión corta para listas y etiquetas: "$250" en vez de "$250.00". */
export function formatMoneyShort(cents: number): string {
  return cents % 100 === 0 ? `$${Math.round(cents / 100).toLocaleString("es-MX")}` : formatMoney(cents);
}

/** Acepta "250", "$250", "1,250.50", "250 pesos". Devuelve null si no hay número. */
export function parsePriceToCents(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,-]/g, "").replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : null;
}

/** Impuesto sobre la venta: 9.75 %, en puntos base como las demás tasas. */
export const SALES_TAX_RATE_BPS = 975;

/**
 * Impuesto de un ticket, sobre lo cobrado ya con descuentos. Es dinero que no es
 * de la tienda ni del consignante, así que no entra al reparto de comisiones.
 */
export function salesTax(amountCents: number, rateBps = SALES_TAX_RATE_BPS): number {
  return Math.round((amountCents * rateBps) / 10000);
}

export function formatRate(bps: number): string {
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 2)} %`;
}

/**
 * Reparte un renglón de venta entre la parte de la tienda y lo que se le
 * entrega al consignante. El payout se calcula por resta para que la suma
 * cuadre siempre al centavo, sin importar el redondeo.
 */
export function splitCommission(
  lineTotalCents: number,
  rateBps: number,
): { commissionCents: number; payoutCents: number } {
  const commissionCents = Math.round((lineTotalCents * rateBps) / 10000);
  return { commissionCents, payoutCents: lineTotalCents - commissionCents };
}

/**
 * Qué % del precio vendido se queda la tienda según quién es dueño de la prenda.
 * Stock propio (dueño = administrador): la tienda se queda todo. Consignante:
 * su tasa pactada, o el default del negocio si no tiene una propia.
 */
export function storeRateFor(
  owner: { role: "owner" | "employee" | "consignor"; storeRateBps: number | null },
  defaultRateBps: number,
): number {
  if (owner.role === "owner") return 10000;
  return owner.storeRateBps ?? defaultRateBps;
}
