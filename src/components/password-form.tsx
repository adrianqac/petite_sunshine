"use client";

import { useActionState } from "react";
import { changePasswordAction, type PasswordState } from "@/app/(app)/perfil/actions";
import { FormError, inputClass, labelClass, primaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(
    changePasswordAction,
    {},
  );
  const t = useMessages();
  const m = t.admin.profile;

  return (
    <form action={action} className="space-y-3">
      <div>
        <label className={labelClass} htmlFor="current">
          {m.current}
        </label>
        <input
          id="current"
          name="current"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="next">
          {m.next}
        </label>
        <input
          id="next"
          name="next"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className={inputClass}
        />
      </div>
      <FormError>{state.error}</FormError>
      {state.saved ? (
        <p className="rounded-xl bg-ok-soft px-3 py-2 text-sm text-ok">{m.saved}</p>
      ) : null}
      <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
        {pending ? t.common.saving : m.submit}
      </button>
    </form>
  );
}
