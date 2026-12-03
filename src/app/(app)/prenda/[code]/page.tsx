import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Printer, ScanLine, MessageCircle } from "lucide-react";
import { requireSupplier } from "@/lib/auth";
import { getItemByCode, getItemDetail, getSaleForItem } from "@/lib/items";
import { formatMoney, formatRate } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/dates";
import { shareText, whatsappUrl } from "@/lib/share";
import { photoUrl } from "@/lib/uploads";
import { itemBarcodeSvg } from "@/lib/barcode";
import { ItemLabel } from "@/components/item-label";
import { cancelReservationAction, reserveItemAction } from "../../inventario/actions";
import { CopyIconButton, CopyTextButton } from "@/components/share-button";
import {
  Card,
  Code,
  Money,
  StatusPill,
  inputClass,
  labelClass,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import { getLocale } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

export default async function PrendaPage({ params }: PageProps<"/prenda/[code]">) {
  const { code } = await params;
  const supplier = await requireSupplier();

  const found = await getItemByCode(decodeURIComponent(code));
  if (!found) notFound();

  const detail = (await getItemDetail(found.item.id))!;
  const { item, photos, reservation } = detail;
  const isOwner = supplier.role === "owner";
  const locale = await getLocale();
  const t = MESSAGES[locale];
  const d = t.items.detail;
  // Con varias piezas hay un renglón de venta por pieza; ahí se muestra el conteo, no el detalle de una.
  const multi = item.quantity > 1;
  const sale = item.status === "sold" && !multi ? await getSaleForItem(item.id) : null;
  const barcodeSvg = itemBarcodeSvg(item.code);

  const ficha = shareText(item, formatMoney(item.listPriceCents));

  return (
    <>
      {photos.length > 0 ? (
        <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pt-4">
          {photos.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={p.id}
              src={photoUrl(p.path)}
              alt={item.title}
              className="h-64 w-52 shrink-0 snap-start rounded-2xl object-cover"
            />
          ))}
        </div>
      ) : null}

      <header className="px-4 pt-4">
        <div className="flex items-center gap-2">
          <Code value={item.code} size="lg" />
          {item.status === "available" ? (
            <CopyIconButton text={item.code} label={d.copyCode} />
          ) : null}
          <StatusPill status={item.status} label={t.catalog.status[item.status]} />
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{item.title}</h1>
        <p className="mt-1 text-sm text-muted">
          {[
            t.catalog.gender[item.gender],
            t.catalog.category[item.category] ?? item.category,
            item.size ? d.size(t.catalog.size[item.size] ?? item.size) : null,
            item.brand,
            item.color,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="mt-1 text-sm text-muted">
          {t.catalog.condition[item.condition]} · {d.from(detail.supplierName)}
        </p>
        <p className="mt-3 text-3xl font-semibold">
          <Money cents={item.listPriceCents} />
          {multi ? <span className="ml-2 text-base font-normal text-muted">{d.each}</span> : null}
        </p>
        {multi ? (
          <p className="mt-1 text-sm font-medium">
            {d.piecesOnFloor(item.stock, item.quantity)}
            {item.quantity > item.stock ? (
              <span className="font-normal text-muted"> · {d.piecesSold(item.quantity - item.stock)}</span>
            ) : null}
          </p>
        ) : null}
        {isOwner && item.costCents ? (
          <p className="mt-1 text-sm text-muted">
            {d.costMargin(formatMoney(item.costCents), formatMoney(item.listPriceCents - item.costCents))}
          </p>
        ) : null}
        {item.notes ? <p className="mt-3 text-sm">{item.notes}</p> : null}
      </header>

      <div className="mt-4 flex flex-wrap gap-2 px-4">
        {item.status === "available" || item.status === "reserved" ? (
          <Link href={`/vender?codigo=${item.code}`} className={primaryButton}>
            <ScanLine size={16} aria-hidden /> {d.sell}
          </Link>
        ) : null}
        <a
          href={whatsappUrl(ficha)}
          target="_blank"
          rel="noreferrer"
          className={secondaryButton}
        >
          <MessageCircle size={16} aria-hidden /> {d.send}
        </a>
        <CopyTextButton text={ficha} />
        <Link href={`/prenda/${item.code}/editar`} className={secondaryButton}>
          <Pencil size={16} aria-hidden /> {d.edit}
        </Link>
      </div>

      <section className="mt-5 px-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{d.label}</h2>
        <Card className="flex items-center gap-4">
          <ItemLabel item={item} svg={barcodeSvg} size="lg" />
          <div className="min-w-0 space-y-2">
            <p className="text-sm text-muted">
              {d.labelHint}
            </p>
            <Link href={`/prenda/${item.code}/etiqueta`} className={secondaryButton}>
              <Printer size={16} aria-hidden /> {item.stock > 1 ? d.printLabels(item.stock) : d.printLabel}
            </Link>
          </div>
        </Card>
      </section>

      {sale ? (
        <section className="mt-5 px-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
            {d.howSold}
          </h2>
          <Card>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">{d.charged}</dt>
                <dd className="font-medium">
                  <Money cents={sale.line.lineTotalCents} />
                </dd>
              </div>
              {isOwner ? (
                <>
                  <div className="flex justify-between">
                    <dt className="text-muted">{d.storeRate(formatRate(sale.line.commissionRateBps))}</dt>
                    <dd>
                      <Money cents={sale.line.commissionCents} />
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-border pt-1.5">
                    <dt className="font-medium">{d.forOwner(detail.supplierName)}</dt>
                    <dd className="font-semibold">
                      <Money cents={sale.line.payoutCents} />
                      {sale.line.payoutCents > 0 ? (
                        <span className="block text-right text-xs font-normal text-muted">
                          {sale.line.settlementId ? d.paid : d.unpaid}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-muted">{d.when}</dt>
                <dd>{formatDateTime(sale.sale.soldAt, locale)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">{d.channel}</dt>
                <dd>{t.catalog.channel[sale.sale.channel]}</dd>
              </div>
              {sale.sale.customerName ? (
                <div className="flex justify-between">
                  <dt className="text-muted">{d.customer}</dt>
                  <dd>{sale.sale.customerName}</dd>
                </div>
              ) : null}
            </dl>
          </Card>
        </section>
      ) : null}

      {reservation ? (
        <section className="mt-5 px-4">
          <Card className="bg-warn-soft">
            <p className="text-sm text-warn">
              {d.reservedBy} <strong>{reservation.customerName}</strong>
              {reservation.customerContact ? ` (${reservation.customerContact})` : ""}{" "}
              {d.until(formatDate(reservation.expiresAt, locale))}
            </p>
            <form action={cancelReservationAction} className="mt-3">
              <input type="hidden" name="itemId" value={item.id} />
              <button className={secondaryButton}>{d.cancelReservation}</button>
            </form>
          </Card>
        </section>
      ) : null}

      {/* Apartar es de una pieza única: con varias se sacarían todas del piso. */}
      {item.status === "available" && item.stock === 1 ? (
        <section className="mt-5 px-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{d.reserve}</h2>
          <Card>
            <form action={reserveItemAction} className="space-y-3">
              <input type="hidden" name="itemId" value={item.id} />
              <div>
                <label className={labelClass} htmlFor="customerName">
                  {d.forWhom}
                </label>
                <input id="customerName" name="customerName" required className={inputClass} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="customerContact">
                    {d.contact}
                  </label>
                  <input
                    id="customerContact"
                    name="customerContact"
                    placeholder={d.contactPlaceholder}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="days">
                    {d.days}
                  </label>
                  <input
                    id="days"
                    name="days"
                    type="number"
                    min={1}
                    max={30}
                    defaultValue={3}
                    className={inputClass}
                  />
                </div>
              </div>
              <button className={`${secondaryButton} w-full`}>{d.reserveSubmit}</button>
            </form>
          </Card>
        </section>
      ) : null}

    </>
  );
}
