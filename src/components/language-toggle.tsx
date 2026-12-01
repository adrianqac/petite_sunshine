"use client";

import { useFormStatus } from "react-dom";
import { Languages } from "lucide-react";
import { clsx } from "clsx";
import { setLocaleAction } from "@/lib/i18n/actions";
import { useLocale, useMessages } from "@/lib/i18n/client";

/**
 * Cambia el idioma de la interfaz (no el del ticket ni las etiquetas, que van
 * siempre en inglés). Es un formulario y no un onClick para que funcione también
 * con JavaScript desactivado, como en los niveles altos de seguridad de Tor Browser.
 */
export function LanguageToggle({ className }: { className?: string }) {
  const locale = useLocale();
  return (
    <form action={setLocaleAction} className={clsx("shrink-0", className)}>
      <input type="hidden" name="locale" value={locale === "es" ? "en" : "es"} />
      <ToggleButton />
    </form>
  );
}

function ToggleButton() {
  const t = useMessages();
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={t.common.lang.label}
      title={t.common.lang.switchTo}
      className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-2 py-1.5 text-xs font-semibold text-muted active:bg-surface-2 disabled:opacity-50"
    >
      <Languages size={14} aria-hidden />
      {t.common.lang.switchToShort}
    </button>
  );
}
