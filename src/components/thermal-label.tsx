import { MESSAGES } from "@/lib/i18n/messages";
import { formatMoneyShort } from "@/lib/money";

const customer = MESSAGES.en.catalog;

type LabelItem = {
  code: string;
  title: string;
  gender: string;
  size: string | null;
  listPriceCents: number;
  /** Notas de la prenda: salen en una línea, cortadas con «…» si no caben. */
  notes?: string | null;
};

/**
 * Tamaño del rollo de la Phomemo M200 (ancho × alto, en mm). Si se cambia de
 * rollo, basta con tocar aquí: la etiqueta y la página se ajustan solas.
 */
export const LABEL_MM = { w: 40, h: 30 } as const;

/**
 * La etiqueta tal como sale de la impresora térmica: una por página, del tamaño
 * exacto del rollo, solo negro (los grises en térmica salen punteados). Solo
 * existe en papel; en pantalla se ve `ItemLabel`. Siempre en inglés: la lee la clienta.
 */
export function ThermalLabel({ item, svg }: { item: LabelItem; svg: string }) {
  return (
    <div
      className="flex flex-col overflow-hidden bg-white px-[1.5mm] py-[1mm] leading-tight text-black break-after-page last:break-after-auto"
      style={{ width: `${LABEL_MM.w}mm`, height: `${LABEL_MM.h}mm` }}
    >
      <div className="flex items-baseline justify-between gap-[1mm]">
        <span className="num text-[13pt] font-bold">{formatMoneyShort(item.listPriceCents)}</span>
        <span className="truncate text-[7pt] font-semibold">
          {customer.gender[item.gender]}
          {item.size ? ` · ${customer.size[item.size] ?? item.size}` : ""}
        </span>
      </div>
      <span className="truncate text-[6.5pt]">{item.title}</span>
      {item.notes?.trim() ? <span className="truncate text-[6pt] italic">{item.notes.trim()}</span> : null}
      {/* Centrado y con aire a los lados: el lector necesita un margen en blanco
          de unos 2.5 mm antes y después de las barras. */}
      <div
        className="mt-[1mm] flex min-h-0 flex-1 justify-center [&>svg]:h-full"
        aria-hidden
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <span className="code mt-[0.5mm] text-center text-[8pt] font-bold">{item.code}</span>
    </div>
  );
}

/**
 * Hace que la página impresa mida lo mismo que la etiqueta y sin márgenes. Va
 * solo en las pantallas de etiquetas: si estuviera en globals.css, cualquier
 * otra página que alguien imprima saldría en 40 × 30 mm.
 */
export function ThermalPageStyle() {
  return (
    <style>{`@media print {
  @page { size: ${LABEL_MM.w}mm ${LABEL_MM.h}mm; margin: 0; }
  html, body, main { margin: 0 !important; padding: 0 !important; max-width: none !important; }
  html, body { height: auto !important; }
  html, body, body div { min-height: 0 !important; }
}`}</style>
  );
}
