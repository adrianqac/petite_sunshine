import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSupplier } from "@/lib/auth";
import { consignorPending, earningsBySupplier, listSettlements } from "@/lib/settlements";
import { formatMoney } from "@/lib/money";
import { formatDate, monthRange } from "@/lib/dates";
import { PayConsignorButton } from "@/components/pay-consignor-button";
import { Card, Code, EmptyState, Money, PageHeader, secondaryButton } from "@/components/ui";
import { getLocale } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

export default async function CuentasPage() {
  const supplier = await requireSupplier();
  // El dinero solo lo ven los administradores; el personal es de sueldo fijo.
  if (supplier.role !== "owner") redirect("/");
  const locale = await getLocale();
  const m = MESSAGES[locale].people.accounts;
  const month = monthRange(new Date(), locale);

  const [pending, settlements, bySupplier] = await Promise.all([
    consignorPending(null),
    listSettlements(null),
    earningsBySupplier(month.from, month.to),
  ]);
  const totalOwed = pending.reduce((a, p) => a + p.payoutCents, 0);
  const monthGross = bySupplier.reduce((a, r) => a + r.grossCents, 0);
  const monthStore = bySupplier.reduce((a, r) => a + r.commissionCents, 0);
  const monthConsignors = bySupplier.reduce((a, r) => a + r.payoutCents, 0);

  return (
    <>
      <PageHeader title={m.title} subtitle={m.subtitle} />

      <div className="space-y-5 px-4">
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{month.label}</h2>
          <Card>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <p className="text-xs text-muted">{m.sold}</p>
                <p className="text-lg font-semibold">
                  <Money cents={monthGross} />
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">{m.forStore}</p>
                <p className="text-lg font-semibold text-ok">
                  <Money cents={monthStore} />
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">{m.forConsignors}</p>
                <p className="text-lg font-semibold">
                  <Money cents={monthConsignors} />
                </p>
              </div>
            </div>
          </Card>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
            {m.toPay}
            {totalOwed > 0 ? ` · ${formatMoney(totalOwed)}` : ""}
          </h2>
          {pending.length === 0 ? (
            <EmptyState title={m.allClear} hint={m.allClearHint} />
          ) : (
            <div className="space-y-2">
              {pending.map((p) => (
                <Card key={p.supplierId}>
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/consignantes/${p.supplierId}`} className="min-w-0">
                      <span className="flex items-center gap-2">
                        <Code value={p.prefix} />
                        <span className="truncate text-sm font-medium">{p.supplierName}</span>
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {m.pendingDetail(p.items, formatMoney(p.grossCents), formatMoney(p.commissionCents))}
                      </span>
                      <span className="mt-1 block text-sm font-medium text-warn">
                        {m.owed(formatMoney(p.payoutCents))}
                      </span>
                    </Link>
                    <PayConsignorButton
                      supplierId={p.supplierId}
                      name={p.supplierName}
                      amountCents={p.payoutCents}
                      items={p.items}
                      className={`${secondaryButton} shrink-0 px-3 py-1.5 text-xs`}
                    >
                      {m.pay}
                    </PayConsignorButton>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{m.paymentsMade}</h2>
          {settlements.length === 0 ? (
            <EmptyState
              title={m.noPayments}
              hint={m.noPaymentsHint}
            />
          ) : (
            <Card className="overflow-hidden p-0">
              <ul className="divide-y divide-border">
                {settlements.map(({ settlement, supplierName }) => (
                  <li key={settlement.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{supplierName}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {formatDate(settlement.periodStart, locale)} – {formatDate(settlement.periodEnd, locale)}
                        {" · "}
                        {settlement.kind === "owner_payout" ? m.soldAmount(formatMoney(settlement.grossCents)) : m.legacy}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold">
                        {settlement.payoutCents < 0 ? "− " : ""}
                        {formatMoney(Math.abs(settlement.payoutCents))}
                      </p>
                      <p className="text-xs text-ok">
                        {m.paidOn(settlement.paidAt ? formatDate(settlement.paidAt, locale) : "")}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      </div>
    </>
  );
}
