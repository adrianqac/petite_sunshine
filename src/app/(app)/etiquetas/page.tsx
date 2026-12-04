import Link from "next/link";
import { Search } from "lucide-react";
import { requireSupplier } from "@/lib/auth";
import { inventoryOwners, listItems } from "@/lib/items";
import { normalizeItemCode } from "@/lib/codes";
import { itemBarcodeSvg } from "@/lib/barcode";
import { LabelSheet } from "@/components/label-sheet";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { EmptyState, PageHeader, inputClass } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";

/**
 * Hoja de etiquetas para imprimir y recortar: se eligen las prendas y se
 * imprimen solo esas. `?codigos=A,B` llega ya con esas prendas seleccionadas
 * (por ejemplo, al terminar una carga desde Excel). Para una sola, ver /prenda/[code]/etiqueta.
 */
export default async function EtiquetasPage({ searchParams }: PageProps<"/etiquetas">) {
  const params = await searchParams;
  await requireSupplier();
  const t = await getMessages();
  const m = t.labels.sheet;
  // `de` = id de un dueño, para imprimir solo lo que acaba de traer un consignante.
  const de = typeof params.de === "string" && /^\d+$/.test(params.de) ? params.de : "";
  const q = typeof params.q === "string" ? params.q : "";
  const codes =
    typeof params.codigos === "string"
      ? [...new Set(params.codigos.split(",").map(normalizeItemCode).filter((c): c is string => !!c))]
      : [];

  const [rows, owners] = await Promise.all([
    listItems({
      supplierId: de ? Number(de) : null,
      // Pedidas por código se muestran aunque ya no estén en piso: alguien las pidió a propósito.
      status: codes.length ? undefined : ["available", "reserved"],
      codes: codes.length ? codes : undefined,
      search: q || undefined,
      limit: codes.length ? codes.length : 200,
    }),
    inventoryOwners(),
  ]);

  const labels = rows.map(({ item }) => ({
    id: item.id,
    code: item.code,
    title: item.title,
    gender: item.gender,
    size: item.size,
    listPriceCents: item.listPriceCents,
    notes: item.notes,
    stock: item.stock,
    svg: itemBarcodeSvg(item.code),
  }));

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={m.title}
          subtitle={codes.length ? m.justAdded(labels.length) : m.onFloor(labels.length)}
        />
        <p className="px-4 pb-3 text-sm text-muted">{m.hint}</p>
        {codes.length ? (
          <p className="px-4 pb-3 text-sm">
            <Link href="/etiquetas" className="font-medium text-accent">
              {m.seeAllOnFloor}
            </Link>
          </p>
        ) : (
          <div className="flex gap-2 px-4 pb-3">
            <form action="/etiquetas" className="relative flex-1">
              <Search
                size={18}
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder={m.searchPlaceholder}
                className={`${inputClass} py-2 pl-10`}
              />
              <input type="hidden" name="de" value={de} />
            </form>
            <form action="/etiquetas">
              <input type="hidden" name="q" value={q} />
              <AutoSubmitSelect name="de" defaultValue={de} aria-label={m.whose} className={`${inputClass} py-2`}>
                <option value="">{t.common.fromEveryone}</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.displayName}
                  </option>
                ))}
              </AutoSubmitSelect>
            </form>
          </div>
        )}
      </div>

      {labels.length === 0 ? (
        <div className="px-4">
          <EmptyState
            title={q ? m.emptySearch : m.emptyFloor}
            hint={q ? m.emptySearchHint : m.emptyFloorHint}
          />
        </div>
      ) : (
        // key: al cambiar filtros la selección empieza de nuevo, en vez de arrastrar ids que ya no se ven.
        <LabelSheet
          key={`${de}|${q}|${codes.join(",")}`}
          labels={labels}
          initialSelected={codes.length ? labels.map((l) => l.id) : []}
        />
      )}
    </>
  );
}
