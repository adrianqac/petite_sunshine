import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { requireSupplier } from "@/lib/auth";
import { dayKey, formatDayKey } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { listPurchases, spendByVendor } from "@/lib/purchases";
import { ConfirmButton } from "@/components/confirm-button";
import { PurchaseForm } from "@/components/purchase-form";
import { Card, EmptyState, Money, PageHeader } from "@/components/ui";
import { deletePurchaseAction } from "./actions";
import { getLocale } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

export default async function ComprasPage() {
  const supplier = await requireSupplier();
  if (supplier.role !== "owner") redirect("/");
  const locale = await getLocale();
  const m = MESSAGES[locale].admin.purchases;
  const scope = null;

  const [rows, vendors, investors] = await Promise.all([
    listPurchases(scope),
    spendByVendor(scope),
    db
      .select({
        id: suppliers.id,
        displayName: suppliers.displayName,
        codePrefix: suppliers.codePrefix,
      })
      .from(suppliers)
      .where(and(eq(suppliers.status, "active"), eq(suppliers.role, "owner")))
      .orderBy(asc(suppliers.displayName)),
  ]);

  const total = rows.reduce((a, r) => a + r.purchase.amountCents, 0);
  const initial = rows.filter((r) => r.purchase.isInitial).reduce((a, r) => a + r.purchase.amountCents, 0);

  return (
    <>
      <PageHeader
        title={m.title}
        subtitle={m.subtitle}
      />

      <div className="space-y-5 px-4">
        <Card>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{m.new}</h2>
          <PurchaseForm investors={investors} currentSupplierId={supplier.id} today={dayKey(new Date())} />
        </Card>

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{m.invested}</h2>
          <Card>
            <div className="flex items-baseline justify-between">
              <span className="text-muted">{m.total}</span>
              <span className="text-2xl font-semibold">
                <Money cents={total} />
              </span>
            </div>
            {initial > 0 ? (
              <p className="mt-1 text-sm text-muted">{m.initialPart(formatMoney(initial))}</p>
            ) : null}
          </Card>
        </section>

        {vendors.length > 0 ? (
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{m.vendors}</h2>
            <Card className="overflow-hidden p-0">
              <ul className="divide-y divide-border">
                {vendors.map((v) => (
                  <li key={v.vendor} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{v.vendor}</span>
                      <span className="text-xs text-muted">{m.purchaseCount(v.purchases)}</span>
                    </span>
                    <span className="text-sm font-medium">
                      <Money cents={v.totalCents} />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        ) : null}

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{m.history}</h2>
          {rows.length === 0 ? (
            <EmptyState
              title={m.emptyTitle}
              hint={m.emptyHint}
            />
          ) : (
            <Card className="overflow-hidden p-0">
              <ul className="divide-y divide-border">
                {rows.map(({ purchase, supplierName, itemCount, listValueCents }) => (
                  <li key={purchase.id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">
                        {purchase.description}
                        {purchase.isInitial ? (
                          <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                            {m.initial}
                          </span>
                        ) : null}
                      </span>
                      <span className="block text-xs text-muted">
                        {formatDayKey(purchase.purchasedOn, locale)}
                        {purchase.vendorName ? ` · ${purchase.vendorName}` : ""}
                        {` · ${m.paidBy(supplierName)}`}
                      </span>
                      {itemCount > 0 ? (
                        <span className="block text-xs text-muted">{m.linked(itemCount, formatMoney(listValueCents))}</span>
                      ) : null}
                      {purchase.notes ? <span className="block text-xs text-muted">{purchase.notes}</span> : null}
                    </span>
                    <span className="flex shrink-0 items-start gap-2">
                      <span className="text-sm font-semibold">
                        <Money cents={purchase.amountCents} />
                      </span>
                      <form action={deletePurchaseAction}>
                        <input type="hidden" name="purchaseId" value={purchase.id} />
                        <ConfirmButton
                          title={m.deleteTitle}
                          confirmLabel={m.deleteConfirm}
                          tone="danger"
                          message={m.deleteMessage(purchase.description)}
                          aria-label={m.deleteLabel(purchase.description)}
                          className="rounded-lg p-1 text-muted hover:text-danger"
                        >
                          <Trash2 size={16} aria-hidden />
                        </ConfirmButton>
                      </form>
                    </span>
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
