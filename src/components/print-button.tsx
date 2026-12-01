"use client";

import { Printer } from "lucide-react";
import { primaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

/** Abre el diálogo de impresión del navegador; lo marcado con .no-print no sale en papel. */
export function PrintButton({ label }: { label?: string }) {
  const t = useMessages();
  return (
    <button type="button" onClick={() => window.print()} className={primaryButton}>
      <Printer size={16} aria-hidden /> {label ?? t.labels.print}
    </button>
  );
}
