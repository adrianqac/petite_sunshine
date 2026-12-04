"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { clsx } from "clsx";
import { Check, Printer } from "lucide-react";
import { ItemLabel } from "./item-label";
import { ThermalLabel, ThermalPageStyle } from "./thermal-label";
import { primaryButton, secondaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

export type SheetLabel = {
  id: number;
  code: string;
  title: string;
  gender: string;
  size: string | null;
  listPriceCents: number;
  notes: string | null;
  /** Piezas iguales en piso: por defecto se imprime una etiqueta por cada una. */
  stock: number;
  svg: string;
};

/**
 * Hoja de etiquetas con selección: se marcan las prendas y se imprimen solo
 * esas. En papel no sale la cuadrícula de la pantalla sino una `ThermalLabel`
 * por página, del tamaño del rollo de la impresora térmica. Una prenda con
 * varias piezas iguales sale repetida, una copia por pieza (se puede ajustar).
 */
export function LabelSheet({ labels, initialSelected = [] }: { labels: SheetLabel[]; initialSelected?: number[] }) {
  const [selected, setSelected] = useState(() => new Set(initialSelected));
  const [printAll, setPrintAll] = useState(false);
  const [copies, setCopies] = useState<Record<number, number>>({});
  const copiesOf = (l: SheetLabel) => copies[l.id] ?? Math.max(1, l.stock);
  const t = useMessages();
  const m = t.labels.sheet;

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // flushSync: el modo de impresión tiene que estar pintado antes de abrir el diálogo.
  const print = (all: boolean) => {
    flushSync(() => setPrintAll(all));
    window.print();
  };

  const count = selected.size;
  // Sin nada marcado (p. ej. Ctrl+P directo) salen todas, nunca una hoja en blanco.
  const toPrint = (printAll || count === 0 ? labels : labels.filter((l) => selected.has(l.id))).flatMap((l) =>
    Array.from({ length: copiesOf(l) }, (_, copy) => ({ ...l, copy })),
  );
  const selectedSheets = labels.filter((l) => selected.has(l.id)).reduce((a, l) => a + copiesOf(l), 0);

  return (
    <>
      <div className="no-print sticky top-[calc(69px+env(safe-area-inset-top))] z-10 flex flex-wrap items-center gap-2 border-b border-border bg-surface/95 px-4 py-2 backdrop-blur">
        <span className="text-sm font-medium">
          {m.selected(count, labels.length)}
        </span>
        <button type="button" onClick={() => setSelected(new Set(labels.map((l) => l.id)))} className="text-sm font-medium text-accent">
          {t.common.all}
        </button>
        <button type="button" onClick={() => setSelected(new Set())} className="text-sm font-medium text-muted">
          {t.common.none}
        </button>
        <span className="flex-1" />
        <button type="button" onClick={() => print(true)} className={`${secondaryButton} px-3 py-1.5 text-xs`}>
          {m.printAll}
        </button>
        <button
          type="button"
          disabled={count === 0}
          onClick={() => print(false)}
          className={`${primaryButton} px-3 py-1.5 text-xs disabled:opacity-50`}
        >
          <Printer size={14} aria-hidden /> {m.printSelected(count)}
          {selectedSheets > count ? ` · ${m.labelCount(selectedSheets)}` : ""}
        </button>
      </div>

      <div className="no-print mt-3 grid grid-cols-3 gap-2 px-4 sm:grid-cols-4">
        {labels.map(({ svg, ...item }) => {
          const on = selected.has(item.id);
          return (
            <div
              key={item.id}
              role="checkbox"
              aria-checked={on}
              aria-label={`${item.code} ${item.title}`}
              tabIndex={0}
              onClick={() => toggle(item.id)}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  toggle(item.id);
                }
              }}
              className={clsx(
                "relative cursor-pointer rounded-lg outline-offset-2",
                on ? "ring-2 ring-accent" : "opacity-60",
              )}
            >
              <ItemLabel item={item} svg={svg} />
              {item.stock > 1 ? (
                // Se puede bajar el número de copias, p. ej. para reponer solo las que se despegaron.
                <label
                  className="mt-1 flex items-center justify-center gap-1 text-[11px] text-muted"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  ×
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={999}
                    aria-label={m.copiesOf(item.code)}
                    value={copiesOf({ ...item, svg })}
                    onChange={(e) => {
                      const n = Math.min(999, Math.max(1, Math.trunc(Number(e.target.value)) || 1));
                      setCopies((prev) => ({ ...prev, [item.id]: n }));
                    }}
                    className="w-12 rounded border border-border bg-surface px-1 py-0.5 text-center num"
                  />
                </label>
              ) : null}
              <span
                className={clsx(
                  "absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border",
                  on ? "border-accent bg-accent text-accent-text" : "border-border bg-surface",
                )}
                aria-hidden
              >
                {on ? <Check size={12} strokeWidth={3} /> : null}
              </span>
            </div>
          );
        })}
      </div>

      <div className="hidden print:block">
        {toPrint.map(({ svg, copy, ...item }) => (
          <ThermalLabel key={`${item.id}-${copy}`} item={item} svg={svg} />
        ))}
      </div>
      <ThermalPageStyle />
    </>
  );
}
