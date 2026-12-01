import Link from "next/link";
import { Tag } from "lucide-react";
import { requireSupplier } from "@/lib/auth";
import { logoutAction } from "@/app/login/actions";
import { PasswordForm } from "@/components/password-form";
import { Card, Code, PageHeader, secondaryButton } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";

export default async function PerfilPage() {
  const supplier = await requireSupplier();
  const t = await getMessages();
  const m = t.admin.profile;

  return (
    <>
      <PageHeader title={supplier.displayName} subtitle={supplier.username ? m.username(supplier.username) : undefined} />

      <section className="space-y-3 px-4">
        <Card>
          <p className="text-sm text-muted">{supplier.role === "owner" ? t.common.owner : t.common.employee}</p>
          {supplier.role === "owner" ? (
            <>
              <p className="mt-2">
                <Code value={supplier.codePrefix} size="xl" />
              </p>
              <p className="mt-2 text-sm text-muted">
                {m.ownerHint1} <Code value={`${supplier.codePrefix}-0001`} />. {m.ownerHint2}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">{m.staffHint}</p>
          )}
        </Card>

        <Link href="/etiquetas" className={`${secondaryButton} w-full`}>
          <Tag size={16} aria-hidden /> {m.printLabels}
        </Link>

        <Card>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{m.password}</h2>
          <PasswordForm />
        </Card>

        <form action={logoutAction}>
          <button className={`${secondaryButton} w-full`}>{m.logout}</button>
        </form>
      </section>
    </>
  );
}
