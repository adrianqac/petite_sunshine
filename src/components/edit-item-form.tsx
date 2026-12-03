"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { updateItemAction, type EditItemState } from "@/app/(app)/inventario/actions";
import { ItemFields, type ItemFieldDefaults, type PiecesField, type PurchaseOption } from "./item-fields";
import { FormError, primaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

export function EditItemForm({
  itemId,
  code,
  defaults,
  purchases,
  pieces,
}: {
  itemId: number;
  code: string;
  defaults: ItemFieldDefaults;
  purchases: PurchaseOption[];
  pieces: PiecesField;
}) {
  const [state, action, pending] = useActionState<EditItemState, FormData>(updateItemAction, {});
  const router = useRouter();
  const t = useMessages();

  useEffect(() => {
    if (state.saved) router.push(`/prenda/${code}`);
  }, [state.saved, code, router]);

  return (
    <form action={action} className="space-y-4 px-4">
      <input type="hidden" name="itemId" value={itemId} />
      <ItemFields defaults={defaults} purchases={purchases} pieces={pieces} />
      <FormError>{state.error}</FormError>
      <button type="submit" disabled={pending} className={`${primaryButton} w-full py-3`}>
        {pending ? t.common.saving : t.items.edit.submit}
      </button>
    </form>
  );
}
