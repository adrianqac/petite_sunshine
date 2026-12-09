import Image from "next/image";
import Link from "next/link";
import { CircleUser } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSupplier } from "@/lib/auth";
import { BottomNav } from "@/components/bottom-nav";
import { ToastProvider } from "@/components/toast";
import { IdleLogout } from "@/components/idle-logout";
import { IDLE_TIMEOUT_SECONDS } from "@/lib/session-token";
import { LanguageToggle } from "@/components/language-toggle";
import { getMessages } from "@/lib/i18n/server";
import { APP_VERSION } from "@/lib/version";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const supplier = await getCurrentSupplier();
  if (!supplier) redirect("/login");
  const t = await getMessages();

  return (
    <ToastProvider>
      <IdleLogout timeoutSeconds={IDLE_TIMEOUT_SECONDS} />
      <div className="flex min-h-full flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 border-b border-border bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center gap-2.5 px-4 py-2.5">
            <Image
              src="/petite-sunshine-icon.png"
              alt=""
              width={48}
              height={48}
              className="rounded-full bg-surface-2"
            />
            {/* La versión siempre a la vista: así se sabe qué versión corre en el servidor. */}
            <span className="flex items-baseline gap-1.5">
              <span className="text-lg font-semibold tracking-tight">Petite Sunshine</span>
              <span className="num text-xs text-muted">v{APP_VERSION}</span>
            </span>
            {/* Quién tiene la sesión abierta, siempre a la vista: en la tienda la misma
                tableta la pueden usar varias personas. Lleva al perfil, donde se cierra sesión. */}
            <Link
              href="/perfil"
              aria-label={t.app.header.session(supplier.displayName)}
              className="ml-auto flex min-w-0 items-center gap-2 rounded-xl px-2 py-1 active:bg-surface-2"
            >
              <span className="min-w-0 text-right leading-tight">
                <span className="block truncate text-sm font-semibold">{supplier.displayName}</span>
                <span className="block truncate text-xs text-muted">
                  {supplier.username ? `@${supplier.username} · ` : ""}
                  {supplier.role === "owner" ? t.common.owner : t.common.employee}
                </span>
              </span>
              <CircleUser size={28} strokeWidth={1.6} className="shrink-0 text-accent" aria-hidden />
            </Link>
            <LanguageToggle />
          </div>
        </header>
        <main className="mx-auto w-full max-w-2xl flex-1 pb-6">{children}</main>
        <BottomNav isOwner={supplier.role === "owner"} />
      </div>
    </ToastProvider>
  );
}
