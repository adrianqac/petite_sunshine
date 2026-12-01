"use client";

import { useActionState } from "react";
import { Check } from "lucide-react";
import { createPurchaseAction, type PurchaseState } from "@/app/(app)/compras/actions";
import { FormError, inputClass, labelClass, primaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

type Investor = { id: number; displayName: string; codePrefix: string };

export function PurchaseForm({
  investors,
  currentSupplierId,
  today,
}: {
  investors: Investor[];
  currentSupplierId: number;
  today: string;
}) {
  const [state, action, pending] = useActionState<PurchaseState, FormData>(createPurchaseAction, {});
  const t = useMessages();
  const m = t.admin.purchaseForm;
  // Al guardar, la key cambia y el formulario queda vacío para la siguiente compra.
  const formKey = state.created ?? "nueva";

  return (
    <div>
      {state.created ? (
        <p className="mb-3 flex items-center gap-2 rounded-2xl bg-ok-soft px-4 py-3 text-sm font-semibold text-ok">
          <Check size={16} aria-hidden /> {m.saved(state.created)}
        </p>
      ) : null}

      <form key={formKey} action={action} className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="description">
            {m.what}
          </label>
          <input
            id="description"
            name="description"
            required
            maxLength={160}
            placeholder={m.whatPlaceholder}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass} htmlFor="amount">
              {m.amount}
            </label>
            <input
              id="amount"
              name="amount"
              inputMode="decimal"
              required
              placeholder="$1,800"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="purchasedOn">
              {m.date}
            </label>
            <input
              id="purchasedOn"
              name="purchasedOn"
              type="date"
              required
              defaultValue={today}
              max={today}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="vendorName">
            {m.vendor}
          </label>
          <input
            id="vendorName"
            name="vendorName"
            maxLength={120}
            placeholder={m.vendorPlaceholder}
            className={inputClass}
          />
        </div>

        {investors.length > 1 ? (
          <div>
            <label className={labelClass} htmlFor="supplierId">
              {m.investor}
            </label>
            <select id="supplierId" name="supplierId" defaultValue={currentSupplierId} className={inputClass}>
              {investors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.displayName} ({s.codePrefix})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <input type="hidden" name="supplierId" value={currentSupplierId} />
        )}

        <label className="flex items-start gap-3 rounded-xl border border-border bg-surface px-3 py-2.5">
          <input type="checkbox" name="isInitial" className="mt-1 size-4 accent-[var(--accent)]" />
          <span className="text-sm">
            <span className="font-medium">{m.initial}</span>
            <span className="block text-xs text-muted">{m.initialHint}</span>
          </span>
        </label>

        <div>
          <label className={labelClass} htmlFor="notes">
            {m.notes}
          </label>
          <textarea id="notes" name="notes" rows={2} className={inputClass} />
        </div>

        <FormError>{state.error}</FormError>

        <button type="submit" disabled={pending} className={`${primaryButton} w-full py-3`}>
          {pending ? t.common.saving : m.submit}
        </button>
      </form>
    </div>
  );
}
