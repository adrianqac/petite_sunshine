import Link from "next/link";
import { redirect } from "next/navigation";
import { asc, inArray, sql } from "drizzle-orm";
import { ChevronRight } from "lucide-react";
import { db } from "@/db";
import { items, saleItems, suppliers } from "@/db/schema";
import { requireSupplier } from "@/lib/auth";
import { formatMoney, formatRate } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { consignorPending } from "@/lib/settlements";
import { logoutAction } from "@/app/login/actions";
import { updateSupplierAction } from "./actions";
import { updateConsignmentRateAction } from "./settings-actions";
import { getBusinessSettings } from "@/lib/settings";
import { InviteForm } from "@/components/invite-form";
import { Card, Code, PageHeader, inputClass, secondaryButton } from "@/components/ui";
import { getLocale } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

export default async function EquipoPage() {
  const current = await requireSupplier();
  if (current.role !== "owner") redirect("/");
  const locale = await getLocale();
  const t = MESSAGES[locale];
  const m = t.people.team;

  const [settings, supplierRows, itemsActiveRows, soldRows, pending] = await Promise.all([
    getBusinessSettings(),
    db.select().from(suppliers).orderBy(asc(suppliers.displayName)),
    db
      .select({ supplierId: items.supplierId, count: sql<number>`count(*)::int` })
      .from(items)
      .where(inArray(items.status, ["available", "reserved"]))
      .groupBy(items.supplierId),
    db
      .select({
        supplierId: saleItems.supplierId,
        soldCents: sql<number>`coalesce(sum(${saleItems.lineTotalCents}), 0)::int`,
      })
      .from(saleItems)
      .groupBy(saleItems.supplierId),
    consignorPending(null),
  ]);

  const itemsActiveMap = new Map(itemsActiveRows.map((r) => [r.supplierId, r.count]));
  const soldMap = new Map(soldRows.map((r) => [r.supplierId, r.soldCents]));
  const pendingMap = new Map(pending.map((p) => [p.supplierId, p.payoutCents]));
  const defaultPct = settings.consignmentRateBps / 100;

  const visible = supplierRows.filter((s) => s.status !== "left");
  const consignors = visible.filter((s) => s.role === "consignor");
  const staff = visible.filter((s) => s.role !== "consignor");
  const takenPrefixes = supplierRows.map((s) => s.codePrefix);

  return (
    <>
      <PageHeader title={m.title} subtitle={m.subtitle} />

      <div className="space-y-5 px-4">
        <Card>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{m.split}</h2>
          <p className="mt-1 text-sm text-muted">{m.splitHint}</p>
          <form action={updateConsignmentRateAction} className="mt-3 flex items-end gap-2">
            <div>
              <label className="block text-xs text-muted" htmlFor="consignmentRate">
                {m.splitLabel(formatRate(settings.consignmentRateBps), formatRate(10000 - settings.consignmentRateBps))}
              </label>
              <input
                id="consignmentRate"
                name="consignmentRate"
                type="number"
                min={0}
                max={100}
                step={0.5}
                defaultValue={defaultPct}
                className={`${inputClass} w-24 py-1.5`}
              />
            </div>
            <button className={`${secondaryButton} px-3 py-1.5 text-xs`}>{m.update}</button>
          </form>
        </Card>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
            {m.consignors(consignors.length)}
          </h2>
          <InviteForm kind="consignor" takenPrefixes={takenPrefixes} defaultRatePct={defaultPct} />
          {consignors.length === 0 ? (
            <p className="text-sm text-muted">{m.noConsignors}</p>
          ) : (
            <Card className="overflow-hidden p-0">
              <ul className="divide-y divide-border">
                {consignors.map((s) => {
                  const owed = pendingMap.get(s.id) ?? 0;
                  return (
                    <li key={s.id}>
                      <Link href={`/consignantes/${s.id}`} className="flex items-center gap-3 px-4 py-3">
                        <Code value={s.codePrefix} size="lg" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {s.displayName}
                            {s.status === "paused" ? <span className="text-xs text-muted"> · {m.paused}</span> : null}
                          </span>
                          <span className="block text-xs text-muted">
                            {m.consignorLine(
                              formatRate(s.storeRateBps ?? settings.consignmentRateBps),
                              s.storeRateBps === null,
                              itemsActiveMap.get(s.id) ?? 0,
                              formatMoney(soldMap.get(s.id) ?? 0),
                            )}
                          </span>
                          {owed > 0 ? (
                            <span className="block text-xs font-medium text-warn">{m.owed(formatMoney(owed))}</span>
                          ) : null}
                        </span>
                        <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{m.staff(staff.length)}</h2>
          <InviteForm kind="staff" takenPrefixes={takenPrefixes} />
          {staff.map((s) => (
            <Card key={s.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Code value={s.codePrefix} size="lg" />
                    <span className="truncate font-medium">{s.displayName}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {m.since(s.role === "owner" ? t.common.owner : t.common.employee, formatDate(s.createdAt, locale))}
                    {s.status === "paused" ? ` · ${m.paused}` : ""}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{m.username(s.username ?? "")}</p>
                </div>
                {s.id !== current.id ? (
                  <form action={updateSupplierAction} className="shrink-0">
                    <input type="hidden" name="supplierId" value={s.id} />
                    <input type="hidden" name="status" value={s.status === "paused" ? "active" : "paused"} />
                    <button className={`${secondaryButton} px-3 py-1.5 text-xs`}>
                      {s.status === "paused" ? m.reactivate : m.pause}
                    </button>
                  </form>
                ) : null}
              </div>
            </Card>
          ))}
        </section>

        <form action={logoutAction} className="pt-3">
          <button className={`${secondaryButton} w-full`}>{m.logout}</button>
        </form>
      </div>
    </>
  );
}
