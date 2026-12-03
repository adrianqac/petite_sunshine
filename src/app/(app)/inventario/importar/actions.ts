"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentSupplier } from "@/lib/auth";
import { CATEGORIES, CONDITIONS, GENDERS } from "@/lib/catalog";
import {
  MAX_IMPORT_ROWS,
  MAX_QUANTITY,
  duplicateKey,
  parseItemsSheet,
  type ImportIssue,
  type ImportRow,
} from "@/lib/import-items";
import { MAX_IMPORT_BYTES, looksLikeXlsx, readFirstSheet } from "@/lib/import-sheet";
import { existingItemsFor, importItems, inventoryOwners } from "@/lib/items";
import { getMessages } from "@/lib/i18n/server";

export type ImportPreview = {
  fileName: string;
  /** Nombre por id de cada dueño que aparece en la carga, para la vista previa. */
  ownerNames: Record<number, string>;
  rows: ImportRow[];
  issues: ImportIssue[];
  /** Prendas que parecen repetidas: no bloquean, pero conviene revisarlas. */
  warnings: ImportIssue[];
  ignoredColumns: string[];
};

export type PreviewState = { error?: string; preview?: ImportPreview };

export async function previewImportAction(
  _prev: PreviewState,
  formData: FormData,
): Promise<PreviewState> {
  const t = await getMessages();
  const e = t.importing.errors;
  const supplier = await getCurrentSupplier();
  if (!supplier) return { error: t.common.sessionExpired };

  // El dueño elegido en el formulario es opcional: aplica a las filas que no
  // traen consignante en el Excel.
  const owners = await inventoryOwners();
  const rawOwner = String(formData.get("supplierId") ?? "").trim();
  const owner = rawOwner ? owners.find((o) => o.id === Number(rawOwner)) : null;
  if (rawOwner && !owner) return { error: e.ownerInactive };

  const file = formData.get("archivo");
  if (!(file instanceof File) || file.size === 0) return { error: e.noFile };
  if (file.size > MAX_IMPORT_BYTES) return { error: e.tooBig };

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!file.name.toLowerCase().endsWith(".xlsx") || !looksLikeXlsx(buffer)) {
    return { error: e.notXlsx };
  }

  let data;
  try {
    data = await readFirstSheet(buffer);
  } catch {
    return { error: e.unreadable };
  }

  const parsed = parseItemsSheet(data, { ownerId: owner?.id ?? null, owners, messages: t.importing.sheet });
  if (parsed.fatal) return { error: parsed.fatal };

  // Subir dos veces el mismo archivo es el error más fácil de cometer: se avisa.
  const seen = new Set(
    (await existingItemsFor([...new Set(parsed.rows.map((r) => r.supplierId))])).map(duplicateKey),
  );
  const warnings: ImportIssue[] = [];
  for (const row of parsed.rows) {
    const key = duplicateKey(row);
    if (seen.has(key)) warnings.push({ line: row.line, message: e.duplicate });
    seen.add(key);
  }

  return {
    preview: {
      fileName: file.name,
      ownerNames: Object.fromEntries(owners.map((o) => [o.id, o.displayName])),
      rows: parsed.rows,
      issues: parsed.issues,
      warnings,
      ignoredColumns: parsed.ignoredColumns,
    },
  };
}

// El cliente devuelve las filas ya leídas; se revalidan aquí porque nada de lo
// que llega del navegador es de fiar, aunque el servidor lo haya mandado antes.
const rowSchema = z.object({
  line: z.number().int().min(1),
  title: z.string().trim().min(1).max(120),
  category: z.enum(CATEGORIES),
  gender: z.enum(GENDERS.map((g) => g.value) as [string, ...string[]]),
  condition: z.enum(CONDITIONS.map((c) => c.value) as [string, ...string[]]),
  priceCents: z.number().int().min(1).max(100_000_000),
  quantity: z.number().int().min(1).max(MAX_QUANTITY),
  costCents: z.number().int().min(0).max(100_000_000).nullable(),
  size: z.string().trim().max(16).nullable(),
  brand: z.string().trim().max(60).nullable(),
  color: z.string().trim().max(40).nullable(),
  notes: z.string().trim().max(500).nullable(),
  supplierId: z.number().int().min(1),
});

export type ImportResult = {
  error?: string;
  created?: { line: number; code: string; title: string }[];
};

export async function confirmImportAction(
  _prev: ImportResult,
  formData: FormData,
): Promise<ImportResult> {
  const t = await getMessages();
  const e = t.importing.errors;
  const supplier = await getCurrentSupplier();
  if (!supplier) return { error: t.common.sessionExpired };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: e.payloadUnreadable };
  }
  const parsed = z.array(rowSchema).min(1).max(MAX_IMPORT_ROWS).safeParse(raw);
  if (!parsed.success) return { error: e.payloadInvalid };
  const rows = parsed.data;

  // Cada fila tiene que seguir siendo de alguien que puede tener prendas: nada
  // de lo que llega del navegador es de fiar, aunque el servidor lo haya mandado así antes.
  const validOwners = new Set((await inventoryOwners()).map((o) => o.id));
  if (rows.some((r) => !validOwners.has(r.supplierId))) {
    return { error: e.ownersChanged };
  }

  const created = await importItems(rows as ImportRow[]);

  revalidatePath("/inventario");
  revalidatePath("/");
  revalidatePath("/etiquetas");
  return { created: created.map(({ line, code, title }) => ({ line, code, title })) };
}
