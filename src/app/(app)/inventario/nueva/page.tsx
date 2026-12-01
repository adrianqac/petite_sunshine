import Link from "next/link";
import { requireSupplier } from "@/lib/auth";
import { inventoryOwners } from "@/lib/items";
import { purchaseOptions } from "@/lib/purchases";
import { NewItemForm } from "@/components/new-item-form";
import { EmptyState, PageHeader, primaryButton } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";

export default async function NuevaPrendaPage({ searchParams }: PageProps<"/inventario/nueva">) {
  const params = await searchParams;
  const supplier = await requireSupplier();
  const isOwner = supplier.role === "owner";
  const c = (await getMessages()).items.create;

  const [owners, purchases] = await Promise.all([
    inventoryOwners(),
    // Las compras solo aplican al stock propio, que es de los administradores.
    isOwner ? purchaseOptions(supplier.id) : Promise.resolve([]),
  ]);
  const requested = Number(params.de);
  const defaultOwnerId = owners.some((o) => o.id === requested) ? requested : null;

  return (
    <>
      <PageHeader
        title={c.title}
        subtitle={c.subtitle}
      />
      {owners.some((o) => o.role === "consignor") || isOwner ? (
        <NewItemForm owners={owners} defaultOwnerId={defaultOwnerId} purchases={purchases} />
      ) : (
        <div className="px-4">
          <EmptyState
            title={c.noConsignors}
            hint={c.noConsignorsHint}
            action={
              <Link href="/inventario" className={primaryButton}>
                {c.backToInventory}
              </Link>
            }
          />
        </div>
      )}
    </>
  );
}
