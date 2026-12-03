import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSupplier } from "@/lib/auth";
import { getItemByCode } from "@/lib/items";
import { itemBarcodeSvg } from "@/lib/barcode";
import { ItemLabel } from "@/components/item-label";
import { ThermalLabel, ThermalPageStyle } from "@/components/thermal-label";
import { PrintButton } from "@/components/print-button";
import { PageHeader, inputClass, secondaryButton } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";

/** Tope de copias de una sola vez: es el mismo que el de piezas iguales por prenda. */
const MAX_COPIES = 999;

/**
 * Etiqueta de una prenda, lista para imprimir. Una pieza: una etiqueta. Si la
 * prenda tiene varias piezas iguales, salen tantas copias idénticas (mismo
 * código) como piezas haya en piso; `?copias=N` lo cambia, p. ej. para
 * reponer solo las que se despegaron.
 */
export default async function EtiquetaPrendaPage({ params, searchParams }: PageProps<"/prenda/[code]/etiqueta">) {
  const { code } = await params;
  const query = await searchParams;
  await requireSupplier();
  const t = await getMessages();
  const m = t.labels.single;

  const found = await getItemByCode(decodeURIComponent(code));
  if (!found) notFound();
  const { item } = found;

  const asked = typeof query.copias === "string" ? Number(query.copias) : NaN;
  const copies = Number.isInteger(asked) && asked >= 1 ? Math.min(asked, MAX_COPIES) : Math.max(1, item.stock);

  const svg = itemBarcodeSvg(item.code);

  return (
    <>
      <div className="no-print">
        <PageHeader title={copies > 1 ? m.titleN(copies) : m.title} subtitle={item.title} />
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
          <PrintButton />
          <form action={`/prenda/${item.code}/etiqueta`} className="flex items-center gap-2">
            <label htmlFor="copias" className="text-sm text-muted">
              {m.copies}
            </label>
            <input
              id="copias"
              name="copias"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_COPIES}
              defaultValue={copies}
              className={`${inputClass} w-20 py-1.5`}
            />
            <button className={`${secondaryButton} px-3 py-1.5 text-xs`}>{m.apply}</button>
          </form>
          <Link href={`/prenda/${item.code}`} className="px-2 py-2 text-sm font-medium text-muted">
            {m.back}
          </Link>
        </div>
        {item.quantity > 1 ? <p className="px-4 pb-3 text-sm text-muted">{m.piecesHint(item.stock)}</p> : null}
      </div>

      <div className="no-print px-4">
        <ItemLabel item={item} svg={svg} size="lg" />
      </div>
      <div className="hidden print:block">
        {Array.from({ length: copies }, (_, i) => (
          <ThermalLabel key={i} item={item} svg={svg} />
        ))}
      </div>
      <ThermalPageStyle />
    </>
  );
}
