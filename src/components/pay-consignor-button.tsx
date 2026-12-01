"use client";

import { useState, useTransition, type ReactNode } from "react";
import { payConsignorAction } from "@/app/(app)/cuentas/actions";
import { formatMoney } from "@/lib/money";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./toast";
import { useMessages } from "@/lib/i18n/client";

/**
 * Paga a un consignante: confirma con el monto a la vista, registra el pago y
 * avisa con un toast. El aviso vive en el layout, así que se ve aunque la
 * tarjeta desaparezca de la lista al quedar pagada.
 */
export function PayConsignorButton({
  supplierId,
  name,
  amountCents,
  items,
  className,
  children,
}: {
  supplierId: number;
  name: string;
  amountCents: number;
  items: number;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const m = useMessages().people.pay;

  const pay = () =>
    startTransition(async () => {
      const result = await payConsignorAction(supplierId);
      setOpen(false);
      if (result.ok) {
        toast({
          tone: "success",
          title: m.done(name),
          detail: m.doneDetail(formatMoney(result.payoutCents), result.items),
        });
      } else {
        toast({ tone: "error", title: m.failed, detail: result.error });
      }
    });

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      <ConfirmDialog
        open={open}
        title={m.title(name)}
        confirmLabel={m.confirm}
        pending={pending}
        onCancel={() => setOpen(false)}
        onConfirm={pay}
      >
        <p className="rounded-2xl bg-accent-soft px-4 py-3 text-center">
          <span className="block text-2xl font-semibold text-text">{formatMoney(amountCents)}</span>
          <span className="block text-xs">{m.forItems(items)}</span>
        </p>
        <p className="mt-3">{m.explain}</p>
      </ConfirmDialog>
    </>
  );
}
