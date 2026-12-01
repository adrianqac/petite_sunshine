"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { clsx } from "clsx";
import { buttonClass, secondaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

/**
 * Confirmación con el diseño de la app, en vez del `window.confirm` del
 * navegador. Es un <dialog> nativo: trae fondo oscurecido, foco atrapado y
 * cierre con Esc sin código extra.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  tone = "primary",
  pending = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  tone?: "primary" | "danger";
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useMessages().common;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onCancel();
      }}
      onClick={(e) => {
        // Clic en el fondo (fuera de la tarjeta) = cancelar.
        if (e.target === e.currentTarget && !pending) onCancel();
      }}
      className="dialog-in m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-border bg-surface p-0 text-text shadow-xl backdrop:bg-text/40 backdrop:backdrop-blur-[2px]"
    >
      <div className="p-5">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {children ? <div className="mt-2 text-sm text-muted">{children}</div> : null}
        <div className="mt-5 flex gap-2">
          <button type="button" disabled={pending} onClick={onCancel} className={`${secondaryButton} flex-1`}>
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className={clsx(
              buttonClass,
              "flex-1 disabled:opacity-60",
              tone === "danger" ? "bg-danger text-white" : "bg-accent text-accent-text",
            )}
          >
            {pending ? t.oneMoment : (confirmLabel ?? t.confirm)}
          </button>
        </div>
      </div>
    </dialog>
  );
}
