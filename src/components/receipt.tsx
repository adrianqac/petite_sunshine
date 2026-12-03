"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { formatMoney, formatRate } from "@/lib/money";

/**
 * Ancho del rollo de la impresora de tickets (ITPP066, 80 mm) y lo que de verdad
 * alcanza a imprimir: el cabezal deja unos 4 mm muertos de cada lado.
 */
const PAPER_MM = 80;
const PRINTABLE_MM = 72;
/**
 * Con una sola prenda el ticket mide menos de 80 mm de alto, y una hoja más ancha
 * que alta el navegador la toma como horizontal y la imprime girada. La hoja nunca
 * baja de este alto, apenas lo justo para que quede vertical.
 */
const MIN_HEIGHT_MM = PAPER_MM + 1;

export type ReceiptData = {
  folio: string;
  soldAt: string;
  soldBy: string;
  paymentLabel: string;
  customerName: string | null;
  /** Una línea por prenda; `priceCents` es el precio de cada pieza. */
  lines: { code: string; title: string; notes: string | null; quantity: number; priceCents: number }[];
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
};

/**
 * Ticket de compra para la clienta: prendas y precios, sin dueños ni comisiones.
 * Solo negro y letra de buen tamaño, que es lo que una térmica imprime limpio.
 * Va en inglés a propósito: es lo que se le entrega a la clienta.
 *
 * El rollo es continuo, así que la página impresa mide lo mismo que el ticket:
 * se mide al montarse y se le dice al navegador con @page. Con una hoja fija la
 * impresora avanzaría papel en blanco hasta completarla.
 */
export function Receipt({ data }: { data: ReceiptData }) {
  const ref = useRef<HTMLDivElement>(null);
  const [heightMm, setHeightMm] = useState<number>();
  const pieces = data.lines.reduce((a, l) => a + l.quantity, 0);

  useLayoutEffect(() => {
    const measure = () => {
      if (ref.current) setHeightMm(Math.max(MIN_HEIGHT_MM, Math.ceil((ref.current.offsetHeight * 25.4) / 96) + 2));
    };
    measure();
    // Las fuentes pueden llegar después del primer pintado y cambiar el alto.
    document.fonts?.ready.then(measure);
    window.addEventListener("beforeprint", measure);
    return () => window.removeEventListener("beforeprint", measure);
  }, []);

  return (
    <>
      <div
        ref={ref}
        className="mx-auto bg-white px-[4mm] py-[3mm] text-[10pt] leading-snug text-black shadow-md print:shadow-none"
        style={{ width: `${PAPER_MM}mm` }}
      >
        <div style={{ width: `${PRINTABLE_MM}mm` }}>
          <p className="text-center text-[15pt] font-bold">Petite Sunshine</p>

          <div className="my-[2mm] border-t border-dashed border-black" />
          <p className="flex justify-between">
            <span>Receipt</span>
            <span className="code font-bold">{data.folio}</span>
          </p>
          <p>{data.soldAt}</p>
          <p>Served by: {data.soldBy}</p>
          {data.customerName ? <p>Customer: {data.customerName}</p> : null}

          <div className="my-[2mm] border-t border-dashed border-black" />
          <ul className="space-y-[1.5mm]">
            {data.lines.map((l) => (
              <li key={l.code}>
                <p className="flex justify-between gap-[2mm]">
                  <span className="min-w-0">{l.title}</span>
                  <span className="num shrink-0">{formatMoney(l.priceCents * l.quantity)}</span>
                </p>
                {l.quantity > 1 ? (
                  <p className="num text-[8pt]">
                    {l.quantity} × {formatMoney(l.priceCents)}
                  </p>
                ) : null}
                {l.notes ? <p className="text-[8pt]">{l.notes}</p> : null}
                <p className="code text-[8pt]">{l.code}</p>
              </li>
            ))}
          </ul>

          <div className="my-[2mm] border-t border-dashed border-black" />
          <p className="flex justify-between">
            <span>
              {pieces} item{pieces === 1 ? "" : "s"}
            </span>
            <span className="num">{formatMoney(data.subtotalCents)}</span>
          </p>
          {data.discountCents > 0 ? (
            <p className="flex justify-between">
              <span>Discount</span>
              <span className="num">−{formatMoney(data.discountCents)}</span>
            </p>
          ) : null}
          {data.taxCents > 0 ? (
            <p className="flex justify-between">
              <span>Tax ({formatRate(data.taxRateBps)})</span>
              <span className="num">{formatMoney(data.taxCents)}</span>
            </p>
          ) : null}
          <p className="mt-[1mm] flex justify-between text-[14pt] font-bold">
            <span>TOTAL</span>
            <span className="num">{formatMoney(data.totalCents)}</span>
          </p>
          <p>Payment: {data.paymentLabel}</p>

          <div className="my-[2mm] border-t border-dashed border-black" />
          <p className="text-center font-bold">Thank you for your purchase!</p>
        </div>
      </div>

      {heightMm ? (
        <style>{`@media print {
  @page { size: ${PAPER_MM}mm ${heightMm}mm; margin: 0; }
  html, body, main { margin: 0 !important; padding: 0 !important; max-width: none !important; }
  html, body { height: auto !important; }
  html, body, body div { min-height: 0 !important; }
}`}</style>
      ) : null}
    </>
  );
}
