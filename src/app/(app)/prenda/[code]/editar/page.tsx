import { notFound } from "next/navigation";
import { requireSupplier } from "@/lib/auth";
import { getItemByCode } from "@/lib/items";
import { purchaseOptions } from "@/lib/purchases";
import { EditItemForm } from "@/components/edit-item-form";
import { Code, PageHeader } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";

export default async function EditarPrendaPage({ params }: PageProps<"/prenda/[code]/editar">) {
  const { code } = await params;
  await requireSupplier();

  const found = await getItemByCode(decodeURIComponent(code));
  if (!found) notFound();

  const { item } = found;

  // Solo se puede ligar a compras del dueño de la prenda.
  const purchases = await purchaseOptions(item.supplierId);

  return (
    <>
      <PageHeader title={(await getMessages()).items.edit.title} subtitle={<Code value={item.code} />} />
      <EditItemForm
        itemId={item.id}
        purchases={purchases}
        code={item.code}
        pieces={{ mode: "edit", stock: item.stock, quantity: item.quantity }}
        defaults={{
          title: item.title,
          category: item.category,
          gender: item.gender,
          size: item.size,
          brand: item.brand,
          color: item.color,
          condition: item.condition,
          price: (item.listPriceCents / 100).toFixed(2),
          cost: item.costCents ? (item.costCents / 100).toFixed(2) : "",
          notes: item.notes,
          purchaseId: item.purchaseId,
        }}
      />
    </>
  );
}
