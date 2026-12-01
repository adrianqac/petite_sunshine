import Link from "next/link";
import { Download } from "lucide-react";
import { requireSupplier } from "@/lib/auth";
import { CATEGORIES } from "@/lib/catalog";
import { MESSAGES } from "@/lib/i18n/messages";
import { MAX_IMPORT_ROWS } from "@/lib/import-items";
import { inventoryOwners } from "@/lib/items";
import { ImportForm } from "@/components/import-form";
import { Card, PageHeader, secondaryButton } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";

export default async function ImportarPage({ searchParams }: PageProps<"/inventario/importar">) {
  const params = await searchParams;
  await requireSupplier();
  const m = (await getMessages()).importing.page;
  const owners = await inventoryOwners();
  const requested = Number(params.de);
  const defaultOwnerId = owners.some((o) => o.id === requested) ? requested : null;

  return (
    <>
      <PageHeader
        title={m.title}
        subtitle={m.subtitle}
      />
      <div className="space-y-4 px-4 pb-4">
        <Card>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm">
            <li>{m.step1}</li>
            <li>
              {/* Los nombres de columna van tal como en la plantilla, que está en inglés. */}
              {m.step2Required} <strong>Title</strong>, <strong>Category</strong>, <strong>Gender</strong>{" "}
              {m.step2Gender} <strong>Price</strong>. {m.step2Rest} <strong>Consignor</strong> {m.step2Optional}
            </li>
            <li>{m.step3}</li>
          </ol>
          <p className="mt-3 text-xs text-muted">
            {m.limits(MAX_IMPORT_ROWS, CATEGORIES.map((c) => MESSAGES.en.catalog.category[c]).join(", "))} {m.sheetNote}
          </p>
          <a href="/api/plantilla-prendas" className={`${secondaryButton} mt-3`}>
            <Download size={16} aria-hidden /> {m.template}
          </a>
        </Card>
      </div>
      <ImportForm owners={owners} defaultOwnerId={defaultOwnerId} />
      <p className="px-4 pt-4 text-sm">
        <Link href="/inventario" className="font-medium text-accent">
          {m.back}
        </Link>
      </p>
    </>
  );
}
