"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/app/login/actions";
import { FormError, inputClass, labelClass, primaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const t = useMessages().app.login;

  return (
    <form action={action} className="space-y-4">
      <div>
        <label className={labelClass} htmlFor="username">
          {t.username}
        </label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className={inputClass}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="password">
          {t.password}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </div>
      <FormError>{state.error}</FormError>
      <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
        {pending ? t.submitting : t.submit}
      </button>
    </form>
  );
}
