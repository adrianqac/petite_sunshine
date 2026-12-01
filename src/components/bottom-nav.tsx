"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { Home, Shirt, ScanLine, BarChart3, Wallet, Users, Receipt } from "lucide-react";
import { useMessages } from "@/lib/i18n/client";

/** `ownerOnly`: dinero y administración. `staffOnly`: lo que al personal le sirve y al administrador ya le cubren otras pantallas. */
const ITEMS = [
  { href: "/", label: "home", icon: Home, exact: true },
  { href: "/inventario", label: "inventory", icon: Shirt },
  { href: "/vender", label: "sell", icon: ScanLine },
  { href: "/ventas", label: "sales", icon: Receipt, staffOnly: true },
  { href: "/reportes", label: "reports", icon: BarChart3, ownerOnly: true },
  { href: "/cuentas", label: "accounts", icon: Wallet, ownerOnly: true },
  { href: "/equipo", label: "team", icon: Users, ownerOnly: true },
] as const;

export function BottomNav({ isOwner }: { isOwner: boolean }) {
  const pathname = usePathname();
  const t = useMessages();
  const items = ITEMS.filter((i) => (isOwner ? !("staffOnly" in i) : !("ownerOnly" in i)));

  return (
    <nav className="no-print sticky bottom-0 z-20 border-t border-border bg-surface/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-2xl">
        {items.map(({ href, label, icon: Icon, ...rest }) => {
          const active = "exact" in rest ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium",
                  active ? "text-accent" : "text-muted",
                )}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 1.8} aria-hidden />
                {t.app.nav[label]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
