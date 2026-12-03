import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSupplier } from "@/lib/auth";
import { getSale } from "@/lib/settlements";
import { formatFolio, groupByCode } from "@/lib/sales";
import { Receipt } from "@/components/receipt";
import { PrintButton } from "@/components/print-button";
import { PageHeader } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

/** El ticket se le entrega a la clienta: va en inglés sin importar el idioma de la interfaz. */
const customer = MESSAGES.en.catalog;

/** Ticket de compra de una venta, para la impresora de 80 mm. Sirve también para reimprimirlo. */
export default async function TicketPage({ params }: PageProps<"/ventas/[id]/ticket">) {
  const { id } = await params;
  await requireSupplier();
  const t = (await getMessages()).sell.ticketPage;
  if (!/^\d+$/.test(id)) notFound();

  const found = await getSale(Number(id));
  if (!found) notFound();
  const { sale, soldBy, lines } = found;
  const folio = formatFolio(sale.id);

  return (
    <>
      <div className="no-print">
        <PageHeader title={t.title} subtitle={folio} />
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
          <PrintButton label={t.print} />
          <Link href="/vender" className="px-2 py-2 text-sm font-medium text-muted">
            {t.another}
          </Link>
        </div>
      </div>

      <Receipt
        data={{
          folio,
          soldAt: sale.soldAt.toLocaleString("en-US", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          soldBy,
          paymentLabel: customer.payment[sale.paymentMethod],
          customerName: sale.customerName,
          lines: groupByCode(lines).map((l) => ({
            code: l.itemCode,
            title: l.itemTitle,
            notes: l.itemNotes,
            quantity: l.quantity,
            priceCents: l.unitPriceCents,
          })),
          subtotalCents: sale.subtotalCents,
          discountCents: sale.discountCents,
          taxRateBps: sale.taxRateBps,
          taxCents: sale.taxCents,
          totalCents: sale.totalCents,
        }}
      />
    </>
  );
}
