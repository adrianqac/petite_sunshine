import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSupplier } from "@/lib/auth";
import { getItemByCode } from "@/lib/items";
import { itemBarcodeSvg } from "@/lib/barcode";
import { ItemLabel } from "@/components/item-label";
import { ThermalLabel, ThermalPageStyle } from "@/components/thermal-label";
import { PrintButton } from "@/components/print-button";
import { PageHeader } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";

/** Etiqueta de una sola prenda, lista para imprimir. Una prenda es una pieza: una etiqueta. */
export default async function EtiquetaPrendaPage({ params }: PageProps<"/prenda/[code]/etiqueta">) {
  const { code } = await params;
  await requireSupplier();
  const t = await getMessages();

  const found = await getItemByCode(decodeURIComponent(code));
  if (!found) notFound();
  const { item } = found;

  const svg = itemBarcodeSvg(item.code);

  return (
    <>
      <div className="no-print">
        <PageHeader title={t.labels.single.title} subtitle={item.title} />
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
          <PrintButton />
          <Link href={`/prenda/${item.code}`} className="px-2 py-2 text-sm font-medium text-muted">
            {t.labels.single.back}
          </Link>
        </div>
      </div>

      <div className="no-print px-4">
        <ItemLabel item={item} svg={svg} size="lg" />
      </div>
      <div className="hidden print:block">
        <ThermalLabel item={item} svg={svg} />
      </div>
      <ThermalPageStyle />
    </>
  );
}
