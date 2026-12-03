import Link from "next/link";
import { Code, Money, StatusPill } from "./ui";
import { photoUrl } from "@/lib/uploads";
import { getMessages } from "@/lib/i18n/server";

export type ItemRow = {
  item: {
    id: number;
    code: string;
    title: string;
    category: string;
    size: string | null;
    brand: string | null;
    listPriceCents: number;
    status: string;
    stock: number;
  };
  supplierName: string;
  photo: string | null;
};

export async function ItemList({ rows, showOwner }: { rows: ItemRow[]; showOwner: boolean }) {
  const t = await getMessages();
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
      {rows.map(({ item, supplierName, photo }) => (
        <li key={item.id}>
          <Link href={`/prenda/${item.code}`} className="flex gap-3 p-3 active:bg-surface-2">
            <div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-2">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoUrl(photo)}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-xs text-muted">
                  {t.items.list.noPhoto}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Code value={item.code} />
                <StatusPill status={item.status} label={t.catalog.status[item.status] ?? item.status} />
              </div>
              <p className="mt-1 truncate font-medium">{item.title}</p>
              <p className="truncate text-xs text-muted">
                {[t.catalog.category[item.category] ?? item.category, item.size && (t.catalog.size[item.size] ?? item.size), item.brand]
                  .filter(Boolean)
                  .join(" · ")}
                {showOwner ? ` · ${supplierName}` : ""}
              </p>
            </div>
            <div className="shrink-0 self-center text-right font-semibold">
              <Money cents={item.listPriceCents} short />
              {item.stock > 1 ? (
                <span className="block text-xs font-normal text-muted">{t.items.list.pieces(item.stock)}</span>
              ) : null}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
