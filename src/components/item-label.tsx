import { clsx } from "clsx";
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
 * Etiqueta en pantalla: código de barras + código + precio. En papel sale
 * `ThermalLabel`. `svg` viene de `itemBarcodeSvg` (se genera en el servidor).
 * Va en inglés, igual que la impresa: es su vista previa. `lg` es para ver o
 * imprimir una sola; `sm` para la hoja con muchas.
 */
export function ItemLabel({ item, svg, size = "sm" }: { item: LabelItem; svg: string; size?: "sm" | "lg" }) {
  const lg = size === "lg";
  return (
    <div
      className={clsx(
        "flex break-inside-avoid flex-col items-center gap-1 rounded-lg border border-border bg-surface text-center",
        lg ? "w-44 shrink-0 p-3" : "p-2",
      )}
    >
      <div
        className={clsx("flex w-full justify-center [&>svg]:h-full [&>svg]:max-w-full", lg ? "h-14" : "h-8")}
        aria-hidden
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <span className={clsx("code font-bold", lg ? "text-base" : "text-xs")}>{item.code}</span>
      <span className={clsx("font-semibold num", lg ? "text-lg" : "text-sm")}>
        {formatMoneyShort(item.listPriceCents)}
      </span>
      <span className={clsx("line-clamp-2 leading-tight text-muted", lg ? "text-xs" : "text-[10px]")}>
        {customer.gender[item.gender]} · {item.title}
        {item.size ? ` · ${customer.size[item.size] ?? item.size}` : ""}
      </span>
      {item.notes?.trim() ? (
        <span className={clsx("w-full truncate italic leading-tight text-muted", lg ? "text-xs" : "text-[10px]")}>
          {item.notes.trim()}
        </span>
      ) : null}
    </div>
  );
}
