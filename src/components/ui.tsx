import Link from "next/link";
import { clsx } from "clsx";
import type { ReactNode } from "react";
import { formatMoney, formatMoneyShort } from "@/lib/money";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={clsx(
        "rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-3 px-4 pt-5 pb-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </header>
  );
}

export function Money({ cents, short = false }: { cents: number; short?: boolean }) {
  return <span className="num">{short ? formatMoneyShort(cents) : formatMoney(cents)}</span>;
}

/** El código de etiqueta, siempre con el mismo aspecto en toda la app. */
export function Code({ value, size = "sm" }: { value: string; size?: "sm" | "lg" | "xl" }) {
  return (
    <span
      className={clsx(
        "code inline-block rounded-md bg-surface-2 font-semibold",
        size === "sm" && "px-1.5 py-0.5 text-xs",
        size === "lg" && "px-2 py-1 text-base",
        size === "xl" && "px-3 py-2 text-2xl",
      )}
    >
      {value}
    </span>
  );
}

const STATUS_STYLES: Record<string, string> = {
  available: "bg-ok-soft text-ok",
  reserved: "bg-warn-soft text-warn",
  sold: "bg-surface-2 text-muted",
  returned: "bg-surface-2 text-muted",
  lost: "bg-danger-soft text-danger",
};

/** `label` lo pone quien la usa, en el idioma de la interfaz (`messages.catalog.status`). */
export function StatusPill({ status, label }: { status: string; label: string }) {
  return (
    <span
      className={clsx(
        "inline-block rounded-full px-2 py-0.5 text-xs font-medium",
        STATUS_STYLES[status] ?? "bg-surface-2 text-muted",
      )}
    >
      {label}
    </span>
  );
}

export function Stat({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-xl font-semibold num">{value}</div>
      {hint ? <div className="mt-0.5 text-xs text-muted">{hint}</div> : null}
    </>
  );
  return href ? (
    <Link href={href} className="rounded-2xl border border-border bg-surface p-3 active:bg-surface-2">
      {body}
    </Link>
  ) : (
    <div className="rounded-2xl border border-border bg-surface p-3">{body}</div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-border px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
      {children}
    </p>
  );
}

export const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50";
export const primaryButton = `${buttonClass} bg-accent text-accent-text active:brightness-95`;
export const secondaryButton = `${buttonClass} border border-border bg-surface text-text active:bg-surface-2`;
export const inputClass =
  "w-full rounded-xl border border-border bg-surface px-3 py-2.5 outline-none focus:border-accent";
export const labelClass = "block text-sm font-medium mb-1.5";
