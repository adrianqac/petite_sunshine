"use client";

import { useActionState } from "react";
import { updateConsignorAction, type ConsignorEditState } from "@/app/(app)/equipo/actions";
import { FormError, inputClass, labelClass, secondaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

export function ConsignorForm({
  supplierId,
  displayName,
  phone,
  storeRatePct,
  defaultRatePct,
}: {
  supplierId: number;
  displayName: string;
  phone: string | null;
  storeRatePct: number | null;
  defaultRatePct: number;
}) {
  const [state, action, pending] = useActionState<ConsignorEditState, FormData>(updateConsignorAction, {});
  const t = useMessages();
  const m = t.people.consignorForm;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="supplierId" value={supplierId} />
      <div>
        <label className={labelClass} htmlFor="displayName">
          {m.name}
        </label>
        <input id="displayName" name="displayName" required defaultValue={displayName} className={inputClass} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass} htmlFor="phone">
            {t.people.invite.whatsapp}
          </label>
          <input id="phone" name="phone" defaultValue={phone ?? ""} className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="storeRate">
            {t.people.invite.storeRate}
          </label>
          <input
            id="storeRate"
            name="storeRate"
            type="number"
            min={0}
            max={100}
            step={0.5}
            defaultValue={storeRatePct ?? ""}
            placeholder={`${defaultRatePct}`}
            className={inputClass}
          />
        </div>
      </div>
      <p className="text-xs text-muted">
        {m.emptyRate(defaultRatePct)}
      </p>
      <FormError>{state.error}</FormError>
      {state.saved ? <p className="rounded-xl bg-ok-soft px-3 py-2 text-sm text-ok">{m.saved}</p> : null}
      <button type="submit" disabled={pending} className={`${secondaryButton} w-full`}>
        {pending ? t.common.saving : m.submit}
      </button>
    </form>
  );
}
