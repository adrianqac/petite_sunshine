import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { MessageCircle, Shirt } from "lucide-react";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { requireSupplier } from "@/lib/auth";
import { inventorySummary } from "@/lib/items";
import { formatMoney, formatRate } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/dates";
import { getBusinessSettings } from "@/lib/settings";
import { consignorPending, listSettlements, pendingLines } from "@/lib/settlements";
import { consignorStatement, whatsappUrl } from "@/lib/share";
import { updateSupplierAction } from "../../equipo/actions";
import { PayConsignorButton } from "@/components/pay-consignor-button";
import { ConsignorForm } from "@/components/consignor-form";
import { Card, Code, EmptyState, Money, PageHeader, Stat, primaryButton, secondaryButton } from "@/components/ui";
import { getLocale } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

/**
 * Estado de cuenta de un consignante. Él no entra al sistema: esta es la
 * pantalla que se le enseña (o se le manda por WhatsApp) cuando pregunta cómo va.
 */
export default async function ConsignantePage({ params }: PageProps<"/consignantes/[id]">) {
  const current = await requireSupplier();
  if (current.role !== "owner") redirect("/");
  const locale = await getLocale();
  const m = MESSAGES[locale].people.consignor;

  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id)) notFound();
  const [person] = await db.select().from(suppliers).where(eq(suppliers.id, id));
  if (!person || person.role !== "consignor") notFound();

  const [settings, inventory, [pending], lines, history] = await Promise.all([
    getBusinessSettings(),
    inventorySummary(id),
    consignorPending(id),
    pendingLines(id),
    listSettlements(id),
  ]);
  const rateBps = person.storeRateBps ?? settings.consignmentRateBps;

  const statement = consignorStatement({
    name: person.displayName,
    inStore: inventory.available.count + inventory.reserved.count,
    unpaidItems: pending.items,
    unpaidGross: formatMoney(pending.grossCents),
    consignorRate: formatRate(10000 - rateBps),
    owed: formatMoney(pending.payoutCents),
  });

  return (
    <>
      <PageHeader
        title={person.displayName}
        subtitle={
          <>
            <Code value={person.codePrefix} /> · {m.rates(formatRate(rateBps), formatRate(10000 - rateBps))}
            {person.storeRateBps === null ? m.general : ""}
          </>
        }
      />

      <div className="space-y-5 px-4">
        <div className="grid grid-cols-3 gap-2">
          <Stat
            label={m.onFloor}
            value={inventory.available.count + inventory.reserved.count}
            hint={formatMoney(inventory.available.valueCents + inventory.reserved.valueCents)}
            href={`/inventario?de=${id}`}
          />
          <Stat label={m.sold} value={inventory.sold.count} hint={m.allTime} href={`/inventario?de=${id}&estado=sold`} />
          <Stat label={m.owed} value={<Money cents={pending.payoutCents} />} hint={m.unpaid(pending.items)} />
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href={`/inventario/nueva?de=${id}`} className={primaryButton}>
            <Shirt size={16} aria-hidden /> {m.receive}
          </Link>
          <a href={whatsappUrl(statement, person.phone)} target="_blank" rel="noreferrer" className={secondaryButton}>
            <MessageCircle size={16} aria-hidden /> {m.sendStatement}
          </a>
        </div>

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{m.unpaidSales}</h2>
          {lines.length === 0 ? (
            <EmptyState title={m.nothingOwed} hint={m.nothingOwedHint} />
          ) : (
            <Card className="overflow-hidden p-0">
              <ul className="divide-y divide-border">
                {lines.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <Code value={l.itemCode} />
                        <span className="truncate text-sm">{l.itemTitle}</span>
                      </span>
                      <span className="block text-xs text-muted">
                        {m.lineDetail(formatDateTime(l.soldAt, locale), formatMoney(l.lineTotalCents), formatMoney(l.commissionCents))}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold">
                      <Money cents={l.payoutCents} />
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between gap-3 bg-accent-soft px-4 py-3">
                <span className="text-sm">
                  {m.totalToPay} <strong>{formatMoney(pending.payoutCents)}</strong>
                </span>
                <PayConsignorButton
                  supplierId={id}
                  name={person.displayName}
                  amountCents={pending.payoutCents}
                  items={pending.items}
                  className={`${primaryButton} px-3 py-1.5 text-xs`}
                >
                  {m.payAndClose}
                </PayConsignorButton>
              </div>
            </Card>
          )}
        </section>

        {history.length > 0 ? (
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{m.previousPayments}</h2>
            <Card className="overflow-hidden p-0">
              <ul className="divide-y divide-border">
                {history.map(({ settlement }) => (
                  <li key={settlement.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span>
                      {settlement.paidAt ? formatDate(settlement.paidAt, locale) : ""}
                      <span className="block text-xs text-muted">
                        {m.paymentDetail(formatMoney(settlement.grossCents), formatMoney(settlement.commissionCents))}
                      </span>
                    </span>
                    <span className="font-semibold">
                      <Money cents={settlement.payoutCents} />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        ) : null}

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{m.details}</h2>
          <Card>
            <ConsignorForm
              supplierId={id}
              displayName={person.displayName}
              phone={person.phone}
              storeRatePct={person.storeRateBps === null ? null : person.storeRateBps / 100}
              defaultRatePct={settings.consignmentRateBps / 100}
            />
            <form action={updateSupplierAction} className="mt-3 border-t border-border pt-3">
              <input type="hidden" name="supplierId" value={id} />
              <input type="hidden" name="status" value={person.status === "paused" ? "active" : "paused"} />
              <button className="text-sm font-medium text-muted">
                {person.status === "paused" ? m.reactivate : m.pause}
              </button>
            </form>
          </Card>
        </section>
      </div>
    </>
  );
}
