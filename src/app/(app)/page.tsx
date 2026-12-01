import Link from "next/link";
import { BarChart3, Plus, ScanLine, Wallet } from "lucide-react";
import { requireSupplier } from "@/lib/auth";
import { inventorySummary } from "@/lib/items";
import { consignorPending, earningsBySupplier, recentSaleLines } from "@/lib/settlements";
import { formatMoney } from "@/lib/money";
import { monthRange, formatDateTime } from "@/lib/dates";
import { Card, Code, Money, PageHeader, Stat, primaryButton, secondaryButton } from "@/components/ui";
import { getLocale } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

export default async function HomePage() {
  const supplier = await requireSupplier();
  const isOwner = supplier.role === "owner";
  const locale = await getLocale();
  const t = MESSAGES[locale];
  const h = t.app.home;
  const month = monthRange(new Date(), locale);

  const [inventory, recent, bySupplier, pending] = await Promise.all([
    inventorySummary(null),
    recentSaleLines(null, 6),
    isOwner ? earningsBySupplier(month.from, month.to) : Promise.resolve([]),
    isOwner ? consignorPending(null) : Promise.resolve([]),
  ]);

  const totalMonth = bySupplier.reduce((a, r) => a + r.grossCents, 0);
  const storeMonth = bySupplier.reduce((a, r) => a + r.commissionCents, 0);
  const owed = pending.reduce((a, p) => a + p.payoutCents, 0);

  return (
    <>
      <PageHeader
        title={h.hello(supplier.displayName)}
        subtitle={isOwner ? h.ownerSubtitle : h.staffSubtitle}
        action={
          <Link
            href="/perfil"
            aria-label={h.yourAccount}
            className="rounded-full border border-border bg-surface px-3 py-2 text-sm font-semibold"
          >
            {supplier.codePrefix}
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 px-4">
        <Link href="/inventario/nueva" className={`${primaryButton} py-3`}>
          <Plus size={18} aria-hidden /> {h.newItem}
        </Link>
        <Link href="/vender" className={`${secondaryButton} py-3`}>
          <ScanLine size={18} aria-hidden /> {t.app.nav.sell}
        </Link>
      </div>

      {isOwner ? (
        <div className="mt-3 grid grid-cols-2 gap-3 px-4">
          <Link href="/reportes" className={secondaryButton}>
            <BarChart3 size={16} aria-hidden /> {t.app.nav.reports}
          </Link>
          <Link href="/cuentas" className={secondaryButton}>
            <Wallet size={16} aria-hidden /> {t.app.nav.accounts}
          </Link>
        </div>
      ) : null}

      <section className="mt-5 px-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{h.inStore}</h2>
        <div className="grid grid-cols-3 gap-2">
          <Stat
            label={h.available}
            value={inventory.available.count}
            hint={formatMoney(inventory.available.valueCents)}
            href="/inventario?estado=available"
          />
          <Stat
            label={h.reserved}
            value={inventory.reserved.count}
            hint={formatMoney(inventory.reserved.valueCents)}
            href="/inventario?estado=reserved"
          />
          <Stat
            label={h.sold}
            value={inventory.sold.count}
            hint={h.allTime}
            href="/inventario?estado=sold"
          />
        </div>
      </section>

      {isOwner ? (
        <section className="mt-5 px-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
            {h.howWeDid(month.label)}
          </h2>
          <Card className="p-0 overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-border px-4 py-3">
              <span className="text-muted">{h.soldTotal}</span>
              <span className="text-xl font-semibold">
                <Money cents={totalMonth} />
              </span>
            </div>
            <div className="flex items-baseline justify-between border-b border-border px-4 py-3">
              <span className="text-muted">{h.forStore}</span>
              <span className="text-xl font-semibold text-ok">
                <Money cents={storeMonth} />
              </span>
            </div>
            {bySupplier.length === 0 ? (
              <p className="px-4 py-4 text-sm text-muted">{h.noSalesMonth}</p>
            ) : (
              <ul className="divide-y divide-border">
                {bySupplier.map((row) => (
                  <li key={row.supplierId} className="flex items-center justify-between px-4 py-2.5">
                    <span className="flex items-center gap-2">
                      <Code value={row.prefix} />
                      <span className="text-sm">
                        {row.role === "consignor" ? row.supplierName : `${t.common.ownStock} · ${row.supplierName}`}
                      </span>
                    </span>
                    <span className="text-right text-sm">
                      <span className="font-medium">
                        <Money cents={row.grossCents} />
                      </span>
                      <span className="block text-xs text-muted">
                        {t.common.items(row.itemsSold)}
                        {row.role === "consignor" ? ` · ${t.common.storeShare(formatMoney(row.commissionCents))}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {owed > 0 ? (
              <Link href="/cuentas" className="flex items-baseline justify-between bg-warn-soft px-4 py-3 text-warn">
                <span className="text-sm font-medium">{h.owedConsignors}</span>
                <span className="font-semibold">
                  <Money cents={owed} />
                </span>
              </Link>
            ) : null}
          </Card>
        </section>
      ) : null}

      <section className="mt-5 px-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{h.latestSales}</h2>
          <Link href="/ventas" className="text-sm font-medium text-accent">
            {h.seeAll}
          </Link>
        </div>
        {recent.length === 0 ? (
          <Card>
            <p className="text-sm text-muted">{h.noSales}</p>
          </Card>
        ) : (
          <Card className="p-0 overflow-hidden">
            <ul className="divide-y divide-border">
              {recent.map(({ line, supplierName }) => (
                <li key={line.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <Code value={line.itemCode} />
                      <span className="truncate text-sm">{line.itemTitle}</span>
                    </span>
                    <span className="block text-xs text-muted">
                      {formatDateTime(line.soldAt, locale)}
                      {` · ${supplierName}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-medium">
                    <Money cents={line.lineTotalCents} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </>
  );
}
