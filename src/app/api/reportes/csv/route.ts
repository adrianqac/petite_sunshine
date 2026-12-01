import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { items, purchases, saleItems, sales, suppliers } from "@/db/schema";
import { getCurrentSupplier } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { dayKey, resolvePeriod } from "@/lib/dates";
import { getLocale } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

const cents = (n: number) => (n / 100).toFixed(2);
const stamp = (d: Date) =>
  `${dayKey(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/**
 * Descarga de ventas o compras del periodo. Igual que la pantalla de
 * reportes, solo para administradores. Encabezados y valores en el idioma de
 * la interfaz de quien la descarga.
 */
export async function GET(req: Request) {
  const supplier = await getCurrentSupplier();
  const locale = await getLocale();
  const t = MESSAGES[locale];
  const c = t.reports.csv;
  if (!supplier || supplier.role !== "owner") return new Response(c.unauthorized, { status: 401 });

  const url = new URL(req.url);
  const period = resolvePeriod(url.searchParams.get("periodo"), new Date(), locale);
  const tipo = url.searchParams.get("tipo") === "compras" ? "compras" : "ventas";

  let csv: string;
  if (tipo === "ventas") {
    const rows = await db
      .select({
        line: saleItems,
        sale: sales,
        supplierName: suppliers.displayName,
        category: items.category,
        gender: items.gender,
        brand: items.brand,
      })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .innerJoin(items, eq(items.id, saleItems.itemId))
      .innerJoin(suppliers, eq(suppliers.id, saleItems.supplierId))
      .where(
        and(
          gte(saleItems.soldAt, period.from),
          lte(saleItems.soldAt, period.to),
        ),
      )
      .orderBy(asc(saleItems.soldAt), asc(saleItems.id));

    csv = toCsv(
      c.sales,
      rows.map(({ line, sale, supplierName, category, gender, brand }) => [
        stamp(line.soldAt),
        sale.id,
        line.itemCode,
        line.itemTitle,
        t.catalog.category[category] ?? category,
        t.catalog.gender[gender],
        brand,
        supplierName,
        sale.customerName,
        t.catalog.channel[sale.channel],
        t.catalog.payment[sale.paymentMethod],
        cents(line.lineTotalCents),
        (line.commissionRateBps / 100).toFixed(2),
        cents(line.commissionCents),
        cents(line.payoutCents),
        line.payoutCents === 0 ? "" : line.settlementId ? c.yes : c.no,
      ]),
    );
  } else {
    const rows = await db
      .select({ purchase: purchases, supplierName: suppliers.displayName })
      .from(purchases)
      .innerJoin(suppliers, eq(suppliers.id, purchases.supplierId))
      .where(
        and(
          gte(purchases.purchasedOn, dayKey(period.from)),
          lte(purchases.purchasedOn, dayKey(period.to)),
        ),
      )
      .orderBy(asc(purchases.purchasedOn), asc(purchases.id));

    csv = toCsv(
      c.purchases,
      rows.map(({ purchase, supplierName }) => [
        purchase.purchasedOn,
        purchase.description,
        purchase.vendorName,
        supplierName,
        cents(purchase.amountCents),
        purchase.isInitial ? c.yes : c.no,
        purchase.notes,
      ]),
    );
  }

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="petite-sunshine-${tipo === "ventas" ? c.fileSales : c.filePurchases}-${period.key}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
