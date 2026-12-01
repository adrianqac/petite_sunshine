import type { Locale } from "../locale";
import * as admin from "./admin";
import * as app from "./app";
import * as catalog from "./catalog";
import * as common from "./common";
import * as importing from "./importing";
import * as items from "./items";
import * as labels from "./labels";
import * as people from "./people";
import * as reports from "./reports";
import * as sell from "./sell";

/**
 * Cada área tiene su archivo con `es` y `en` lado a lado, y `en` está tipado
 * como `typeof es`: si falta una traducción, no compila.
 */
const areas = { admin, app, catalog, common, importing, items, labels, people, reports, sell };

type Areas = typeof areas;
export type Messages = { [K in keyof Areas]: Areas[K]["es"] };

function pick(locale: Locale): Messages {
  return Object.fromEntries(Object.entries(areas).map(([k, v]) => [k, v[locale]])) as Messages;
}

export const MESSAGES: Record<Locale, Messages> = { es: pick("es"), en: pick("en") };
