"use client";

import { useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import { createConsignorAction, inviteStaffAction, type InviteState } from "@/app/(app)/equipo/actions";
import { suggestPrefixes } from "@/lib/codes";
import { Card, Code, FormError, inputClass, labelClass, primaryButton, secondaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

/**
 * Alta de una persona. `consignor`: quien deja su ropa (sin acceso al sistema,
 * con su % opcional). `staff`: administrador o empleado, con usuario y contraseña.
 */
export function InviteForm({
  kind,
  takenPrefixes,
  defaultRatePct,
}: {
  kind: "consignor" | "staff";
  takenPrefixes: string[];
  defaultRatePct?: number;
}) {
  const [state, action, pending] = useActionState<InviteState, FormData>(
    kind === "consignor" ? createConsignorAction : inviteStaffAction,
    {},
  );
  const [name, setName] = useState("");
  const [prefix, setPrefix] = useState("");
  const [open, setOpen] = useState(false);
  const t = useMessages();
  const m = t.people.invite;

  const taken = new Set(takenPrefixes);
  const suggestions = suggestPrefixes(name).filter((p) => !taken.has(p));
  const isConsignor = kind === "consignor";

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${isConsignor ? primaryButton : secondaryButton} w-full`}
      >
        <UserPlus size={18} aria-hidden /> {isConsignor ? m.newConsignor : m.addStaff}
      </button>
    );
  }

  return (
    <Card>
      <form action={action} className="space-y-3">
        <div>
          <label className={labelClass} htmlFor={`${kind}-displayName`}>
            {m.name}
          </label>
          <input
            id={`${kind}-displayName`}
            name="displayName"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor={`${kind}-prefix`}>
            {m.prefix}
          </label>
          <input
            id={`${kind}-prefix`}
            name="prefix"
            required
            maxLength={3}
            value={prefix}
            onChange={(e) => setPrefix(e.target.value.toUpperCase())}
            placeholder="MA"
            className={`${inputClass} code uppercase`}
          />
          {suggestions.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
              {m.suggestions}
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPrefix(s)}
                  className="code rounded-md bg-surface-2 px-1.5 py-0.5 font-semibold"
                >
                  {s}
                </button>
              ))}
            </div>
          ) : null}
          <p className="mt-1.5 text-xs text-muted">
            {isConsignor ? m.prefixConsignor : m.prefixStaff}{" "}
            {prefix ? <Code value={`${prefix}-0001`} /> : "XX-0001"} {m.prefixForever}
          </p>
        </div>

        {isConsignor ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="consignor-phone">
                {m.whatsapp}
              </label>
              <input id="consignor-phone" name="phone" className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="consignor-storeRate">
                {m.storeRate}
              </label>
              <input
                id="consignor-storeRate"
                name="storeRate"
                type="number"
                min={0}
                max={100}
                step={0.5}
                placeholder={`${defaultRatePct ?? ""}`}
                className={inputClass}
              />
            </div>
            <p className="col-span-2 -mt-1 text-xs text-muted">
              {m.emptyRate(defaultRatePct ?? 0, 100 - (defaultRatePct ?? 0))}
            </p>
          </div>
        ) : (
          <>
            <div>
              <label className={labelClass} htmlFor="staff-role">
                {m.role}
              </label>
              <select id="staff-role" name="role" defaultValue="employee" className={inputClass}>
                <option value="employee">{m.roleEmployee}</option>
                <option value="owner">{m.roleOwner}</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass} htmlFor="staff-username">
                  {m.username}
                </label>
                <input
                  id="staff-username"
                  name="username"
                  required
                  minLength={3}
                  maxLength={40}
                  pattern="[A-Za-z0-9._\-]+"
                  title={m.usernameTitle}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="staff-phone">
                  {m.whatsapp}
                </label>
                <input id="staff-phone" name="phone" className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="staff-password">
                {m.password}
              </label>
              <input id="staff-password" name="password" required minLength={8} className={inputClass} />
              <p className="mt-1 text-xs text-muted">{m.passwordHint}</p>
            </div>
          </>
        )}

        <FormError>{state.error}</FormError>
        {state.created ? (
          <p className="rounded-xl bg-ok-soft px-3 py-2 text-sm text-ok">
            {isConsignor ? m.consignorCreated : m.accountCreated}: {state.created}.
          </p>
        ) : null}

        <div className="flex gap-2">
          <button type="submit" disabled={pending} className={`${primaryButton} flex-1`}>
            {pending ? t.common.saving : isConsignor ? m.registerConsignor : m.createAccount}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="px-3 text-sm font-medium text-muted"
          >
            {m.close}
          </button>
        </div>
      </form>
    </Card>
  );
}
