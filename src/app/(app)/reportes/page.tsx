import Link from "next/link";
import { redirect } from "next/navigation";
import { clsx } from "clsx";
import { Download, ShoppingBag } from "lucide-react";
import { requireSupplier } from "@/lib/auth";
import { PERIODS, formatDate, formatDayKey, resolvePeriod } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import {
  aggregateSales,
  investment,
  recoveredAllTime,
  recoveryProgress,
  reportLines,
  stockToSell,
} from "@/lib/reports";
import { Card, EmptyState, Money, PageHeader, Stat, secondaryButton } from "@/components/ui";
import { getLocale } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

function Ranking({
  rows,
  labels,
}: {
  rows: { key: string; label: string; items: number; grossCents: number }[];
  labels?: Record<string, string>;
}) {
  const max = Math.max(1, ...rows.map((r) => r.items));
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => (
        <li key={r.key} className="px-4 py-2.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium">{labels?.[r.label] ?? r.label}</span>
            <span className="shrink-0">
              {r.items} · <Money cents={r.grossCents} />
            </span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-surface-2" aria-hidden>
            <div className="h-full rounded-full bg-accent" style={{ width: `${(r.items / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{title}</h2>
      {children}
    </section>
  );
}

export default async function ReportesPage({ searchParams }: PageProps<"/reportes">) {
  const params = await searchParams;
  const supplier = await requireSupplier();
  // El dinero solo lo ven los administradores; el personal es de sueldo fijo.
  if (supplier.role !== "owner") redirect("/");
  const locale = await getLocale();
  const t = MESSAGES[locale];
  const r = t.reports;

  const period = resolvePeriod(params.periodo, new Date(), locale);
  // Siempre la vista de la tienda: stock propio + la parte de la tienda en consignación.
  const scope = null;

  const [lines, periodInvestment, totalInvestment, recovered, stock] = await Promise.all([
    reportLines(scope, period.from, period.to),
    investment(scope, period.key === "todo" ? undefined : period.from, period.key === "todo" ? undefined : period.to),
    investment(scope),
    recoveredAllTime(scope),
    stockToSell(scope),
  ]);
  const report = aggregateSales(lines, scope);
  const progress = recoveryProgress(totalInvestment.totalCents, recovered);
  const balance = report.keptCents - periodInvestment.totalCents;
  const consignorsCents = report.grossCents - report.keptCents;

  const qs = (patch: Record<string, string>) => new URLSearchParams({ periodo: period.key, ...patch }).toString();

  return (
    <>
      <PageHeader
        title={r.title}
        subtitle={r.subtitle}
        action={
          <Link href="/compras" className={`${secondaryButton} no-print`}>
            <ShoppingBag size={16} aria-hidden /> {r.purchases}
          </Link>
        }
      />

      <div className="space-y-5 px-4">
        <div className="no-print space-y-2">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {PERIODS.map((p) => (
              <Link
                key={p}
                href={`/reportes?${qs({ periodo: p })}`}
                className={clsx(
                  "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium",
                  period.key === p
                    ? "bg-accent text-accent-text"
                    : "border border-border bg-surface text-muted",
                )}
              >
                {t.common.periods[p]}
              </Link>
            ))}
          </div>
        </div>

        <Section title={r.sales(period.label)}>
          <div className="grid grid-cols-2 gap-2">
            <Stat label={r.sold} value={<Money cents={report.grossCents} />} hint={r.tickets(report.tickets)} />
            <Stat
              label={r.forStore}
              value={<Money cents={report.keptCents} />}
              hint={r.consignorsShare(formatMoney(consignorsCents))}
            />
            <Stat label={r.items} value={report.itemsSold} hint={r.itemsSold} />
            <Stat label={r.avgTicket} value={<Money cents={report.avgTicketCents} />} />
          </div>
        </Section>

        <Section title={r.profit(period.label)}>
          <Card>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">{r.keptByStore}</dt>
                <dd className="font-medium">
                  <Money cents={report.keptCents} />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">{r.invested}</dt>
                <dd className="font-medium">− <Money cents={periodInvestment.totalCents} /></dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-border pt-2">
                <dt className="font-medium">{r.balance}</dt>
                <dd className={clsx("text-xl font-semibold", balance < 0 ? "text-danger" : "text-ok")}>
                  <Money cents={balance} />
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-muted">
              {r.balanceHint}
            </p>
          </Card>
        </Section>

        <Section title={r.recovery}>
          <Card>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">{r.investedTotal}</dt>
                <dd className="font-medium"><Money cents={totalInvestment.totalCents} /></dd>
              </div>
              {totalInvestment.initialCents > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-muted">{r.initialInvestment}</dt>
                  <dd><Money cents={totalInvestment.initialCents} /></dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-muted">{r.recovered}</dt>
                <dd className="font-medium"><Money cents={recovered} /></dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-border pt-2">
                <dt className="font-medium">{progress.profitCents >= 0 ? r.gain : r.toRecover}</dt>
                <dd className={clsx("text-xl font-semibold", progress.profitCents < 0 ? "text-warn" : "text-ok")}>
                  <Money cents={Math.abs(progress.profitCents)} />
                </dd>
              </div>
            </dl>
            {progress.recoveredPct !== null ? (
              <div className="mt-3">
                <div className="h-2 rounded-full bg-surface-2" aria-hidden>
                  <div
                    className="h-full rounded-full bg-ok"
                    style={{ width: `${Math.min(100, progress.recoveredPct)}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted">{r.recoveredPct(progress.recoveredPct)}</p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted">
                {r.noInvestment}{" "}
                <Link href="/compras" className="font-medium text-accent">
                  {r.registerPurchase}
                </Link>{" "}
                {r.orCost}
              </p>
            )}
            <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
              {r.stockOnFloor} <strong>{stock.count}</strong> {r.stockValue(stock.count)}{" "}
              <strong>{formatMoney(stock.valueCents)}</strong>.
            </p>
          </Card>
        </Section>

        {report.itemsSold === 0 ? (
          <EmptyState title={r.emptyTitle} hint={r.emptyHint} />
        ) : (
          <>
            <Section title={r.byDay}>
              <Card className="overflow-hidden p-0">
                <ul className="divide-y divide-border">
                  {report.byDay.slice(0, 31).map((d) => (
                    <li key={d.key} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <span>
                        {formatDayKey(d.key, locale)}
                        <span className="block text-xs text-muted">{r.dayDetail(d.tickets, d.items)}</span>
                      </span>
                      <span className="font-medium"><Money cents={d.grossCents} /></span>
                    </li>
                  ))}
                </ul>
              </Card>
            </Section>

            <Section title={r.byGender}>
              <Card className="overflow-hidden p-0"><Ranking rows={report.byGender} labels={t.catalog.gender} /></Card>
            </Section>

            <Section title={r.byCategory}>
              <Card className="overflow-hidden p-0"><Ranking rows={report.byCategory.slice(0, 8)} labels={t.catalog.category} /></Card>
            </Section>

            {report.byBrand.length > 0 ? (
              <Section title={r.byBrand}>
                <Card className="overflow-hidden p-0"><Ranking rows={report.byBrand.slice(0, 8)} /></Card>
              </Section>
            ) : null}

            <Section title={r.byCustomer}>
              <Card className="overflow-hidden p-0">
                {report.byCustomer.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-muted">
                    {r.noCustomers}
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {report.byCustomer.slice(0, 10).map((c) => (
                      <li key={c.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{c.name}</span>
                          <span className="block text-xs text-muted">
                            {r.customerDetail(c.tickets, c.items, formatDate(c.last, locale))}
                            {c.contact ? ` · ${c.contact}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold"><Money cents={c.grossCents} /></span>
                      </li>
                    ))}
                  </ul>
                )}
                {report.walkIn.items > 0 ? (
                  <p className="border-t border-border bg-surface-2 px-4 py-2 text-xs text-muted">
                    {r.walkIn(report.walkIn.items, formatMoney(report.walkIn.grossCents))}
                  </p>
                ) : null}
              </Card>
            </Section>

            <Section title={r.howSold}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Card className="overflow-hidden p-0"><Ranking rows={report.byChannel} labels={t.catalog.channel} /></Card>
                <Card className="overflow-hidden p-0"><Ranking rows={report.byPayment} labels={t.catalog.payment} /></Card>
              </div>
            </Section>
          </>
        )}

        <Section title={r.download}>
          <div className="no-print flex flex-wrap gap-2">
            <a
              href={`/api/reportes/csv?${qs({ tipo: "ventas" })}`}
              className={secondaryButton}
            >
              <Download size={16} aria-hidden /> {r.salesCsv}
            </a>
            <a href={`/api/reportes/csv?${qs({ tipo: "compras" })}`} className={secondaryButton}>
              <Download size={16} aria-hidden /> {r.purchasesCsv}
            </a>
          </div>
        </Section>
      </div>
    </>
  );
}
