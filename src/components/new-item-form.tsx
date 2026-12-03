"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { createItemAction, type NewItemState } from "@/app/(app)/inventario/actions";
import type { InventoryOwner } from "@/lib/items";
import { ItemFields, type PurchaseOption } from "./item-fields";
import { PhotoPicker } from "./photo-picker";
import { Code, FormError, inputClass, labelClass, primaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

export function NewItemForm({
  owners,
  defaultOwnerId,
  purchases,
}: {
  owners: InventoryOwner[];
  defaultOwnerId: number | null;
  purchases: PurchaseOption[];
}) {
  const [state, action, pending] = useActionState<NewItemState, FormData>(createItemAction, {});
  const t = useMessages();
  const c = t.items.create;
  const formRef = useRef<HTMLDivElement>(null);
  // El alta suele hacerse en tandas de muchas prendas seguidas: al guardar,
  // la key cambia con el código recién asignado y el formulario se vacía solo.
  const formKey = state.createdCode ?? "nueva";
  // En una tanda casi siempre todo es del mismo consignante: se conserva el
  // último elegido aunque el formulario se vacíe.
  const [ownerId, setOwnerId] = useState(defaultOwnerId ? String(defaultOwnerId) : "");
  const consignors = owners.filter((o) => o.role === "consignor");
  const store = owners.filter((o) => o.role === "owner");

  useEffect(() => {
    if (state.createdCode) formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [state.createdCode]);

  return (
    <div ref={formRef} className="px-4">
      {state.createdCode ? (
        <div className="mb-4 rounded-2xl bg-ok-soft px-4 py-3 text-ok">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Check size={16} aria-hidden /> {c.saved}
          </p>
          <p className="mt-2 text-sm">
            {c.writeCode}{" "}
            <Code value={state.createdCode} size="lg" />
          </p>
          {state.createdQuantity && state.createdQuantity > 1 ? (
            <p className="mt-1 text-sm">{c.samePieces(state.createdQuantity)}</p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <Link href={`/prenda/${state.createdCode}`} className="text-sm font-medium underline">
              {c.viewItem}
            </Link>
            {state.createdQuantity && state.createdQuantity > 1 ? (
              <Link href={`/prenda/${state.createdCode}/etiqueta`} className="text-sm font-medium underline">
                {c.printLabels(state.createdQuantity)}
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      <form key={formKey} action={action} className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="supplierId">
            {c.whose}
          </label>
          <select
            id="supplierId"
            name="supplierId"
            required
            value={ownerId}
            onChange={(e) => setOwnerId(e.target.value)}
            className={inputClass}
          >
            <option value="" disabled>
              {c.choose}
            </option>
            {consignors.length > 0 ? (
              <optgroup label={c.consignors}>
                {consignors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.displayName} ({s.codePrefix})
                  </option>
                ))}
              </optgroup>
            ) : null}
            {store.length > 0 ? (
              <optgroup label={c.ownStock}>
                {store.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.displayName} ({s.codePrefix})
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </div>

        <div>
          <span className={labelClass}>{c.photos}</span>
          <PhotoPicker />
        </div>

        <ItemFields purchases={purchases} />

        <FormError>{state.error}</FormError>

        <button type="submit" disabled={pending} className={`${primaryButton} w-full py-3`}>
          {pending ? t.common.saving : c.submit}
        </button>
      </form>
    </div>
  );
}
