import Link from "next/link";
import { Printer } from "lucide-react";
import { requireSupplier } from "@/lib/auth";
import { listSales } from "@/lib/settlements";
import { formatFolio, groupByCode } from "@/lib/sales";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Card, Code, EmptyState, Money, PageHeader } from "@/components/ui";
import { getLocale } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

export default async function VentasPage() {
  const supplier = await requireSupplier();
  const isOwner = supplier.role === "owner";
  const locale = await getLocale();
  const t = MESSAGES[locale];
  const m = t.sell.sales;
  const rows = await listSales(null);

  return (
    <>
      <PageHeader
        title={m.title}
        subtitle={m.subtitle}
      />
      <div className="space-y-3 px-4">
        {rows.length === 0 ? (
          <EmptyState title={m.emptyTitle} hint={m.emptyHint} />
        ) : (
          rows.map(({ sale, soldBy, lines }) => (
            <Card key={sale.id} className="p-0 overflow-hidden">
              <div className="flex items-baseline justify-between border-b border-border px-4 py-2.5">
                <span>
                  <span className="code text-sm font-semibold">{formatFolio(sale.id)}</span>
                  <span className="ml-2 text-xs text-muted">{formatDateTime(sale.soldAt, locale)}</span>
                </span>
                <span className="flex items-baseline gap-3">
                  <Link
                    href={`/ventas/${sale.id}/ticket`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent"
                  >
                    <Printer size={14} aria-hidden /> {m.receipt}
                  </Link>
                  <span className="font-semibold">
                    <Money cents={sale.totalCents} />
                  </span>
                </span>
              </div>
              <ul className="divide-y divide-border">
                {groupByCode(lines.map(({ line, supplierName }) => ({ ...line, supplierName }))).map((line) => (
                  <li key={line.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <Code value={line.itemCode} />
                      <span className="truncate text-sm">
                        {line.quantity > 1 ? `${line.quantity} × ` : ""}
                        {line.itemTitle}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-sm">
                      <Money cents={line.lineTotalCents} />
                      <span className="block text-xs text-muted">
                        {line.supplierName}
                        {isOwner && line.payoutCents > 0 ? ` · ${t.common.storeShare(formatMoney(line.commissionCents))}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="bg-surface-2 px-4 py-2 text-xs text-muted">
                {t.catalog.channel[sale.channel]} · {t.catalog.payment[sale.paymentMethod]} · {m.soldBy(soldBy)}
                {sale.customerName ? ` · ${sale.customerName}` : ""}
                {sale.discountCents > 0 ? ` · ${m.discount(formatMoney(sale.discountCents))}` : ""}
              </p>
            </Card>
          ))
        )}
      </div>
    </>
  );
}
