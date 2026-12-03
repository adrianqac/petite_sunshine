"use client";

import { useActionState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, FileSpreadsheet } from "lucide-react";
import {
  confirmImportAction,
  previewImportAction,
  type ImportResult,
  type PreviewState,
} from "@/app/(app)/inventario/importar/actions";
import { formatMoney } from "@/lib/money";
import { useMessages } from "@/lib/i18n/client";
import type { InventoryOwner } from "@/lib/items";
import { Card, Code, FormError, inputClass, primaryButton, secondaryButton } from "./ui";

export function ImportForm({ owners, defaultOwnerId }: { owners: InventoryOwner[]; defaultOwnerId: number | null }) {
  const [preview, previewAction, previewing] = useActionState<PreviewState, FormData>(
    previewImportAction,
    {},
  );
  const [result, confirmAction, importing] = useActionState<ImportResult, FormData>(
    confirmImportAction,
    {},
  );
  const t = useMessages();
  const m = t.importing.form;

  if (result.created) {
    return (
      <div className="space-y-4 px-4">
        <div className="rounded-2xl bg-ok-soft px-4 py-3 text-ok">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Check size={16} aria-hidden /> {m.loaded(result.created.length)}
          </p>
          <p className="mt-1 text-sm">
            {m.range(result.created[0].code, result.created[result.created.length - 1].code)}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Link href={`/etiquetas?codigos=${result.created.map((c) => c.code).join(",")}`} className={primaryButton}>
            {m.printLabels}
          </Link>
          <Link href="/inventario" className={secondaryButton}>
            {m.seeInventory}
          </Link>
        </div>
        <Card className="overflow-hidden p-0">
          <ul className="max-h-96 divide-y divide-border overflow-y-auto">
            {result.created.map((c) => (
              <li key={c.code} className="flex items-center gap-2 px-4 py-2 text-sm">
                <Code value={c.code} />
                <span className="truncate">{c.title}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    );
  }

  const p = preview.preview;
  const blocked = !!p && p.issues.length > 0;
  const warned = new Set(p?.warnings.map((w) => w.line));

  return (
    <div className="space-y-4 px-4">
      <form action={previewAction} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{m.whose}</span>
          <select name="supplierId" defaultValue={defaultOwnerId ?? ""} className={inputClass}>
            <option value="">{m.fromColumn}</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.role === "owner" ? m.ownStock(o.displayName) : o.displayName} ({o.codePrefix})
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-muted">{m.whoseHint}</span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{m.file}</span>
          <input
            type="file"
            name="archivo"
            required
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className={inputClass}
          />
        </label>
        <FormError>{preview.error}</FormError>
        <button type="submit" disabled={previewing} className={`${secondaryButton} w-full py-3`}>
          <FileSpreadsheet size={18} aria-hidden /> {previewing ? m.checking : m.check}
        </button>
      </form>

      {p ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
            {m.preview(p.fileName)}
          </h2>

          {p.ignoredColumns.length > 0 ? (
            <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">
              {m.ignored(p.ignoredColumns.join(", "))}
            </p>
          ) : null}

          {blocked ? (
            <div className="rounded-2xl bg-danger-soft px-4 py-3 text-danger" role="alert">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <AlertTriangle size={16} aria-hidden /> {m.blocked(p.issues.length)}
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {p.issues.slice(0, 50).map((i) => (
                  <li key={i.line}>
                    <strong>{m.row(i.line)}</strong> {i.message}
                  </li>
                ))}
                {p.issues.length > 50 ? <li>{m.more(p.issues.length - 50)}</li> : null}
              </ul>
              <p className="mt-2 text-sm">{m.fixAndRetry}</p>
            </div>
          ) : (
            <p className="rounded-2xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok">
              {m.ready(p.rows.length)}
              <span className="mt-1 block font-normal">
                {Object.entries(
                  p.rows.reduce<Record<number, number>>((acc, r) => ({ ...acc, [r.supplierId]: (acc[r.supplierId] ?? 0) + 1 }), {}),
                )
                  .map(([id, n]) => `${p.ownerNames[Number(id)]}: ${n}`)
                  .join(" · ")}
              </span>
            </p>
          )}

          {p.warnings.length > 0 ? (
            <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">
              {m.duplicates(
                p.warnings.length,
                p.warnings.slice(0, 10).map((w) => w.line).join(", ") + (p.warnings.length > 10 ? "…" : ""),
              )}
            </p>
          ) : null}

          {p.rows.length > 0 ? (
            <Card className="overflow-hidden p-0">
              <ul className="max-h-96 divide-y divide-border overflow-y-auto">
                {p.rows.map((r) => (
                  <li key={r.line} className="px-4 py-2.5">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-medium">
                        {r.quantity > 1 ? `${r.quantity} × ` : ""}
                        {r.title}
                        {warned.has(r.line) ? (
                          <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-xs text-warn">{m.maybeDuplicate}</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 font-medium">{formatMoney(r.priceCents)}</span>
                    </div>
                    <p className="text-xs text-muted">
                      {m.rowDetail(r.line)} · {p.ownerNames[r.supplierId]} · {t.catalog.gender[r.gender]} ·{" "}
                      {t.catalog.category[r.category] ?? r.category}
                      {r.size ? ` · ${t.catalog.size[r.size] ?? r.size}` : ""}
                      {r.brand ? ` · ${r.brand}` : ""}
                      {r.color ? ` · ${r.color}` : ""} · {t.catalog.condition[r.condition]}
                      {r.costCents !== null ? ` · ${m.cost(formatMoney(r.costCents))}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {!blocked && p.rows.length > 0 ? (
            <form action={confirmAction} className="space-y-3">
              <input type="hidden" name="payload" value={JSON.stringify(p.rows)} />
              <FormError>{result.error}</FormError>
              <button type="submit" disabled={importing} className={`${primaryButton} w-full py-3`}>
                {importing ? m.importing : m.submit(p.rows.length)}
              </button>
            </form>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
