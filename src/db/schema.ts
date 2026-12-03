import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Todo el dinero se guarda en centavos (MXN) como entero.
 * Las comisiones se guardan en puntos base: 2000 bps = 20 %.
 */

/**
 * owner: administra la tienda (entra al sistema, ve dinero, liquida).
 * employee: personal de sueldo fijo; entra a vender y dar de alta prendas, no ve dinero.
 * consignor: deja su ropa a consignación; no entra al sistema, solo es dueño de prendas.
 */
export const supplierRole = pgEnum("supplier_role", ["owner", "employee", "consignor"]);
export const supplierStatus = pgEnum("supplier_status", ["active", "paused", "left"]);
export const itemCondition = pgEnum("item_condition", [
  "nuevo_con_etiqueta",
  "como_nuevo",
  "muy_bueno",
  "bueno",
  "con_detalles",
]);
/** Para quién es la prenda: sección de niña o de niño (se guarda como "mujer" / "hombre"). */
export const itemGender = pgEnum("item_gender", ["mujer", "hombre"]);
export const itemStatus = pgEnum("item_status", [
  "available",
  "reserved",
  "sold",
  "returned",
  "lost",
]);
export const saleChannel = pgEnum("sale_channel", [
  "presencial",
  "whatsapp",
  "instagram",
  "otro",
]);
export const paymentMethod = pgEnum("payment_method", [
  "efectivo",
  "transferencia",
  "tarjeta",
  "otro",
]);
export const reservationStatus = pgEnum("reservation_status", [
  "active",
  "converted",
  "expired",
  "cancelled",
]);
export const settlementStatus = pgEnum("settlement_status", ["open", "paid"]);
/**
 * owner_payout: lo que la tienda le entrega a un consignante. Es el único que
 * se crea hoy; los otros dos quedan por los cortes del modelo anterior (cuando
 * cada socio cobraba y se quedaba comisión por vender prenda ajena).
 */
export const settlementKind = pgEnum("settlement_kind", [
  "owner_payout",
  "seller_commission",
  "person_net",
]);

/**
 * Toda persona del negocio: administradores y empleados (con acceso) y
 * consignantes (sin acceso; usuario y contraseña quedan vacíos).
 * `codePrefix` es la identidad del dueño en cada etiqueta y nunca cambia: es
 * lo que permite saber de quién era una prenda con solo leer el código.
 */
export const suppliers = pgTable(
  "suppliers",
  {
    id: serial("id").primaryKey(),
    codePrefix: varchar("code_prefix", { length: 3 }).notNull(),
    displayName: varchar("display_name", { length: 80 }).notNull(),
    /** Con lo que entra al sistema, en minúsculas. Solo personal. */
    username: varchar("username", { length: 40 }),
    phone: varchar("phone", { length: 30 }),
    passwordHash: text("password_hash"),
    role: supplierRole("role").notNull().default("consignor"),
    /**
     * Solo consignantes: % del precio vendido que se queda la tienda. null = el
     * default del negocio (`businessSettings.consignmentRateBps`).
     */
    storeRateBps: integer("store_rate_bps"),
    status: supplierStatus("status").notNull().default("active"),
    /**
     * Idioma de la interfaz que eligió ("es" | "en"). null = el default. Se guarda
     * aquí y no solo en una cookie porque Tor Browser borra las cookies al cerrarse.
     */
    locale: varchar("locale", { length: 2 }),
    /** Siguiente correlativo de prenda. Nunca retrocede, aunque se borren prendas. */
    nextItemSeq: integer("next_item_seq").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("suppliers_code_prefix_idx").on(t.codePrefix),
    uniqueIndex("suppliers_username_idx").on(t.username),
  ],
);

/**
 * Una compra es dinero que salió para conseguir mercancía: un lote, una paca,
 * un pedido. `supplierId` es quien puso el dinero (y a quien le cuenta como
 * inversión); `vendorName` es a quién se le compró, texto libre a propósito.
 * `isInitial` marca lo que se metió para arrancar el negocio.
 */
export const purchases = pgTable(
  "purchases",
  {
    id: serial("id").primaryKey(),
    supplierId: integer("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    vendorName: varchar("vendor_name", { length: 120 }),
    description: varchar("description", { length: 160 }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    isInitial: boolean("is_initial").notNull().default(false),
    purchasedOn: date("purchased_on", { mode: "string" }).notNull(),
    notes: text("notes"),
    createdBySupplierId: integer("created_by_supplier_id")
      .notNull()
      .references(() => suppliers.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("purchases_supplier_idx").on(t.supplierId, t.purchasedOn)],
);

export const items = pgTable(
  "items",
  {
    id: serial("id").primaryKey(),
    /** Código de etiqueta, p. ej. AD-0042. Único en todo el sistema. */
    code: varchar("code", { length: 12 }).notNull(),
    supplierId: integer("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    title: varchar("title", { length: 120 }).notNull(),
    category: varchar("category", { length: 40 }).notNull(),
    gender: itemGender("gender").notNull(),
    size: varchar("size", { length: 16 }),
    brand: varchar("brand", { length: 60 }),
    color: varchar("color", { length: 40 }),
    condition: itemCondition("condition").notNull().default("muy_bueno"),
    listPriceCents: integer("list_price_cents").notNull(),
    /**
     * Piezas idénticas bajo este mismo código (p. ej. 10 orejeras iguales, una
     * sola etiqueta repetida). `quantity` es cuántas entraron en total y nunca
     * baja al vender; `stock` es cuántas siguen en piso. Lo normal en ropa de
     * segunda mano es 1 y 1. Invariante: quantity − stock = piezas vendidas.
     */
    quantity: integer("quantity").notNull().default(1),
    stock: integer("stock").notNull().default(1),
    /** Lo que le costó al dueño cada pieza (stock propio). Solo lo ven los administradores. */
    costCents: integer("cost_cents"),
    /** Compra de la que salió la prenda. Si está ligada, su costo ya cuenta en la compra. */
    purchaseId: integer("purchase_id").references(() => purchases.id, { onDelete: "set null" }),
    status: itemStatus("status").notNull().default("available"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    soldAt: timestamp("sold_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("items_code_idx").on(t.code),
    check("items_stock_check", sql`${t.stock} >= 0 and ${t.stock} <= ${t.quantity}`),
    index("items_supplier_status_idx").on(t.supplierId, t.status),
    index("items_category_idx").on(t.category),
    index("items_gender_idx").on(t.gender),
  ],
);

export const itemPhotos = pgTable(
  "item_photos",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("item_photos_item_idx").on(t.itemId, t.position)],
);

/** Apartados: la prenda se saca del piso de venta sin estar cobrada todavía. */
export const reservations = pgTable(
  "reservations",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    customerName: varchar("customer_name", { length: 120 }).notNull(),
    customerContact: varchar("customer_contact", { length: 120 }),
    depositCents: integer("deposit_cents").notNull().default(0),
    status: reservationStatus("status").notNull().default("active"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    createdBySupplierId: integer("created_by_supplier_id")
      .notNull()
      .references(() => suppliers.id),
  },
  (t) => [index("reservations_item_status_idx").on(t.itemId, t.status)],
);

/** Una venta = un ticket. Puede llevar prendas de varias proveedoras a la vez. */
export const sales = pgTable(
  "sales",
  {
    id: serial("id").primaryKey(),
    channel: saleChannel("channel").notNull().default("presencial"),
    paymentMethod: paymentMethod("payment_method").notNull().default("efectivo"),
    customerName: varchar("customer_name", { length: 120 }),
    customerContact: varchar("customer_contact", { length: 120 }),
    subtotalCents: integer("subtotal_cents").notNull(),
    discountCents: integer("discount_cents").notNull().default(0),
    /** Tasa congelada al vender. Las ventas de antes del impuesto quedan en 0. */
    taxRateBps: integer("tax_rate_bps").notNull().default(0),
    taxCents: integer("tax_cents").notNull().default(0),
    /** Lo que pagó la clienta: subtotal − descuento + impuesto. */
    totalCents: integer("total_cents").notNull(),
    /** Quién cobró (administrador o empleado). El dinero entra a la tienda. */
    soldBySupplierId: integer("sold_by_supplier_id")
      .notNull()
      .references(() => suppliers.id),
    notes: text("notes"),
    soldAt: timestamp("sold_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sales_sold_at_idx").on(t.soldAt)],
);

/**
 * El renglón de venta es la unidad contable del negocio: fija a quién se le debe
 * cuánto. Siempre es una pieza: tres orejeras iguales son tres renglones. `commissionCents` es la parte de la tienda y `payoutCents` la de la
 * consignante, con la tasa congelada al momento de vender. En prendas de stock
 * propio (dueño = administrador) la tienda se queda el 100 %.
 */
export const saleItems = pgTable(
  "sale_items",
  {
    id: serial("id").primaryKey(),
    saleId: integer("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id),
    supplierId: integer("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    itemCode: varchar("item_code", { length: 12 }).notNull(),
    itemTitle: varchar("item_title", { length: 120 }).notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    lineDiscountCents: integer("line_discount_cents").notNull().default(0),
    lineTotalCents: integer("line_total_cents").notNull(),
    commissionRateBps: integer("commission_rate_bps").notNull(),
    commissionCents: integer("commission_cents").notNull(),
    /**
     * Comisión por vender prenda ajena del modelo anterior. Las ventas nuevas la
     * dejan en 0; se conserva para que los renglones viejos sigan cuadrando.
     */
    sellerCommissionRateBps: integer("seller_commission_rate_bps").notNull().default(0),
    sellerCommissionCents: integer("seller_commission_cents").notNull().default(0),
    payoutCents: integer("payout_cents").notNull(),
    settlementId: integer("settlement_id").references(() => settlements.id),
    /** Del modelo anterior (ver sellerCommissionCents). */
    sellerSettlementId: integer("seller_settlement_id").references(() => settlements.id),
    soldAt: timestamp("sold_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Una prenda con varias piezas se vende en varios renglones (uno por pieza).
    index("sale_items_item_idx").on(t.itemId),
    index("sale_items_supplier_idx").on(t.supplierId, t.soldAt),
    index("sale_items_settlement_idx").on(t.settlementId),
  ],
);

/** Corte de cuentas: lo que se le entrega a una proveedora por un periodo. */
export const settlements = pgTable(
  "settlements",
  {
    id: serial("id").primaryKey(),
    supplierId: integer("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    /** Hoy siempre owner_payout: lo que se le pagó a un consignante. */
    kind: settlementKind("kind").notNull().default("owner_payout"),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    grossCents: integer("gross_cents").notNull(),
    commissionCents: integer("commission_cents").notNull(),
    /** Solo en cortes viejos kind = "person_net": las dos mitades del neto. */
    receivableCents: integer("receivable_cents").notNull().default(0),
    payableCents: integer("payable_cents").notNull().default(0),
    payoutCents: integer("payout_cents").notNull(),
    status: settlementStatus("status").notNull().default("open"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (t) => [index("settlements_supplier_idx").on(t.supplierId, t.periodEnd)],
);

export type Supplier = typeof suppliers.$inferSelect;
/**
 * Configuración del negocio. Fila única (id fijo = 1): no hay varias hileras
 * que sincronizar, solo se actualiza in place.
 */
export const businessSettings = pgTable("business_settings", {
  id: integer("id").primaryKey().default(1),
  /** % que se queda la tienda de cada prenda vendida en consignación, salvo que el consignante tenga uno propio. */
  consignmentRateBps: integer("consignment_rate_bps").notNull().default(4000),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Purchase = typeof purchases.$inferSelect;
export type BusinessSettings = typeof businessSettings.$inferSelect;
export type Item = typeof items.$inferSelect;
export type Sale = typeof sales.$inferSelect;
export type SaleItem = typeof saleItems.$inferSelect;
export type Settlement = typeof settlements.$inferSelect;
