import Link from "next/link";
import { FileSpreadsheet, Plus, Search, Tag } from "lucide-react";
import { clsx } from "clsx";
import { requireSupplier } from "@/lib/auth";
import { inventoryOwners, listItems } from "@/lib/items";
import { CATEGORIES, GENDERS } from "@/lib/catalog";
import { ItemList } from "@/components/item-list";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";

const STATUS_TABS = [
  { value: "available", label: "available" },
  { value: "reserved", label: "reserved" },
  { value: "sold", label: "sold" },
  { value: "", label: "all" },
] as const;

export default async function InventarioPage({ searchParams }: PageProps<"/inventario">) {
  const params = await searchParams;
  await requireSupplier();
  const t = await getMessages();
  const m = t.items.inventory;

  const q = typeof params.q === "string" ? params.q : "";
  const estado = typeof params.estado === "string" ? params.estado : "available";
  const categoria = typeof params.categoria === "string" ? params.categoria : "";
  const sexo = params.sexo === "mujer" || params.sexo === "hombre" ? params.sexo : "";
  // `de` = id de un dueño para ver solo sus prendas; vacío = todo el inventario.
  const de = typeof params.de === "string" && /^\d+$/.test(params.de) ? params.de : "";

  const [rows, owners] = await Promise.all([
    listItems({
      supplierId: de ? Number(de) : null,
      status: estado ? [estado] : undefined,
      category: categoria || undefined,
      gender: sexo || undefined,
      search: q || undefined,
    }),
    inventoryOwners(),
  ]);

  const qs = (patch: Record<string, string>) => {
    const next = new URLSearchParams({ q, estado, categoria, de, sexo, ...patch });
    for (const [k, v] of [...next.entries()]) if (!v) next.delete(k);
    return `/inventario?${next.toString()}`;
  };

  return (
    <>
      <PageHeader
        title={m.title}
        subtitle={t.common.items(rows.length)}
        action={
          <div className="flex gap-2">
            <Link href={de ? `/etiquetas?de=${de}` : "/etiquetas"} className={secondaryButton} aria-label={m.printLabels}>
              <Tag size={18} aria-hidden />
            </Link>
            <Link href="/inventario/importar" className={secondaryButton} aria-label={m.importExcel}>
              <FileSpreadsheet size={18} aria-hidden /> Excel
            </Link>
            <Link href={de ? `/inventario/nueva?de=${de}` : "/inventario/nueva"} className={primaryButton} aria-label={m.newItem}>
              <Plus size={18} aria-hidden /> {m.new}
            </Link>
          </div>
        }
      />

      <div className="space-y-3 px-4">
        <form action="/inventario" className="relative">
          <Search
            size={18}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={m.searchPlaceholder}
            className={`${inputClass} pl-10`}
          />
          <input type="hidden" name="estado" value={estado} />
          <input type="hidden" name="de" value={de} />
          <input type="hidden" name="sexo" value={sexo} />
        </form>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {STATUS_TABS.map((tab) => (
            <Link
              key={tab.value || "todas"}
              href={qs({ estado: tab.value })}
              className={clsx(
                "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium",
                estado === tab.value
                  ? "bg-accent text-accent-text"
                  : "border border-border bg-surface text-muted",
              )}
            >
              {m.tabs[tab.label]}
            </Link>
          ))}
        </div>

        <div className="flex w-fit rounded-xl border border-border p-0.5 text-sm">
          {[{ value: "", label: m.bothGenders }, ...GENDERS.map((g) => ({ value: g.value, label: t.catalog.gender[g.value] }))].map((opt) => (
            <Link
              key={opt.value || "ambos"}
              href={qs({ sexo: opt.value })}
              className={clsx(
                "rounded-lg px-3 py-1 font-medium",
                sexo === opt.value ? "bg-surface-2 text-text" : "text-muted",
              )}
            >
              {opt.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <form action="/inventario" className="flex-1">
            <input type="hidden" name="q" value={q} />
            <input type="hidden" name="estado" value={estado} />
            <input type="hidden" name="categoria" value={categoria} />
            <input type="hidden" name="sexo" value={sexo} />
            <AutoSubmitSelect name="de" defaultValue={de} aria-label={m.filterOwner} className={`${inputClass} py-2`}>
              <option value="">{t.common.fromEveryone}</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.role === "owner" ? `${t.common.store} · ${o.displayName}` : o.displayName}
                </option>
              ))}
            </AutoSubmitSelect>
          </form>
          <form action="/inventario" className="flex-1">
            <input type="hidden" name="q" value={q} />
            <input type="hidden" name="estado" value={estado} />
            <input type="hidden" name="de" value={de} />
            <input type="hidden" name="sexo" value={sexo} />
            <AutoSubmitSelect
              name="categoria"
              defaultValue={categoria}
              aria-label={m.filterCategory}
              className={`${inputClass} py-2`}
            >
              <option value="">{m.allCategories}</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t.catalog.category[c]}
                </option>
              ))}
            </AutoSubmitSelect>
          </form>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title={m.emptyTitle}
            hint={q ? m.emptySearch : m.emptyHint}
            action={
              <Link href="/inventario/nueva" className={primaryButton}>
                <Plus size={18} aria-hidden /> {m.newItem}
              </Link>
            }
          />
        ) : (
          <ItemList rows={rows} showOwner={!de} />
        )}
      </div>
    </>
  );
}
