"use client";

import { useRef, useState, type ReactNode } from "react";
import { ConfirmDialog } from "./confirm-dialog";
import { useMessages } from "@/lib/i18n/client";

/** Botón de envío que pide confirmación (con el diálogo de la app) antes de mandar su formulario. */
export function ConfirmButton({
  message,
  title,
  confirmLabel,
  tone = "primary",
  className,
  "aria-label": ariaLabel,
  children,
}: {
  message: ReactNode;
  title?: string;
  confirmLabel?: string;
  tone?: "primary" | "danger";
  className?: string;
  "aria-label"?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const t = useMessages().common;

  return (
    <>
      <button ref={ref} type="button" aria-label={ariaLabel} className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      <ConfirmDialog
        open={open}
        title={title ?? t.areYouSure}
        confirmLabel={confirmLabel ?? t.yesContinue}
        tone={tone}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          ref.current?.form?.requestSubmit();
        }}
      >
        {message}
      </ConfirmDialog>
    </>
  );
}
