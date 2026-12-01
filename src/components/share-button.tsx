"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { Copy, Check } from "lucide-react";
import { secondaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

/** Copia la ficha de la prenda para pegarla en un chat o una publicación. */
export function CopyTextButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const t = useMessages().common;

  return (
    <button
      type="button"
      className={secondaryButton}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      {copied ? t.copied : (label ?? t.copyListing)}
    </button>
  );
}

/**
 * Igual que `CopyTextButton`, pero solo el icono — para pegarlo junto a un
 * código de etiqueta en vez de meterlo en la fila de botones grandes.
 */
export function CopyIconButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const t = useMessages().common;

  return (
    <button
      type="button"
      aria-label={copied ? t.copied : label}
      title={label}
      className={clsx(
        "rounded-lg p-1.5 text-muted active:bg-surface-2",
        copied && "text-ok",
      )}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
    </button>
  );
}
