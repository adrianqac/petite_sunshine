import { sql, eq } from "drizzle-orm";
import { suppliers } from "@/db/schema";
import type { DbOrTx } from "@/db";

/**
 * El código de etiqueta es la pieza central del sistema: es lo único que se
 * escribe a mano en la prenda y tiene que bastar para saber de quién es.
 *
 *     AD-0042
 *     │   └── correlativo propio de esa proveedora, 4 dígitos
 *     └────── prefijo fijo e irrepetible de la proveedora
 *
 * Reglas que lo hacen confiable:
 *  - el prefijo nunca cambia ni se reasigna, aunque alguien deje el negocio;
 *  - el correlativo nunca se reutiliza, aunque la prenda se venda o se retire;
 *  - por construcción es único global, sin necesidad de un contador compartido.
 */

export const CODE_RE = /^([A-Z]{2,3})-(\d{4,6})$/;
const RESERVED_PREFIXES = new Set(["ADM", "SYS", "NEW", "TMP"]);

export function formatItemCode(prefix: string, seq: number): string {
  return `${prefix.toUpperCase()}-${String(seq).padStart(4, "0")}`;
}

/**
 * Acepta lo que sea que teclee alguien con el celular en una mano y la prenda
 * en la otra: "ad42", "AD 0042", "ad-42", "  Ad-0042 ".
 * También lo que manda un lector de código de barras configurado con otra
 * distribución de teclado que la de Windows: el guion llega como "/", "'" o "?".
 * Devuelve el código canónico o null si no hay forma de interpretarlo.
 */
export function normalizeItemCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^([A-Z]{2,3})(\d{1,6})$/.exec(cleaned);
  if (!m) return null;
  const seq = Number(m[2]);
  if (!Number.isInteger(seq) || seq < 1) return null;
  return formatItemCode(m[1], seq);
}

export function isValidPrefix(prefix: string): boolean {
  const p = prefix.trim().toUpperCase();
  return /^[A-Z]{2,3}$/.test(p) && !RESERVED_PREFIXES.has(p);
}

/** Propone un prefijo a partir del nombre: "María Fernanda" -> "MF" -> "MAF". */
export function suggestPrefixes(displayName: string): string[] {
  const words = displayName
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w));
  const out: string[] = [];
  const push = (p: string) => {
    if (isValidPrefix(p) && !out.includes(p)) out.push(p);
  };
  const first = words[0] ?? "";
  const second = words[1] ?? "";
  if (first && second) push(first[0] + second[0]);
  push(first.slice(0, 2));
  if (first && second) push(first.slice(0, 2) + second[0]);
  push(first.slice(0, 3));
  return out;
}

/**
 * Reserva el siguiente correlativo de una proveedora de forma atómica.
 * Debe llamarse dentro de la misma transacción que inserta la prenda: el
 * UPDATE toma el lock de la fila, así que dos altas simultáneas nunca pueden
 * quedarse con el mismo número.
 */
export async function allocateItemCode(tx: DbOrTx, supplierId: number): Promise<string> {
  const [row] = await tx
    .update(suppliers)
    .set({ nextItemSeq: sql`${suppliers.nextItemSeq} + 1`, updatedAt: new Date() })
    .where(eq(suppliers.id, supplierId))
    .returning({ prefix: suppliers.codePrefix, nextSeq: suppliers.nextItemSeq });

  if (!row) throw new Error(`No existe la proveedora ${supplierId}`);
  // returning() entrega el valor ya incrementado: el que nos toca es el anterior.
  return formatItemCode(row.prefix, row.nextSeq - 1);
}

/**
 * Reserva `count` correlativos seguidos de una proveedora con un solo UPDATE.
 * Sirve para cargas masivas: los códigos salen en orden y sin huecos, y el
 * lock de la fila impide que otra alta simultánea se meta en medio del bloque.
 */
export async function allocateItemCodeBlock(
  tx: DbOrTx,
  supplierId: number,
  count: number,
): Promise<string[]> {
  if (count < 1) return [];
  const [row] = await tx
    .update(suppliers)
    .set({ nextItemSeq: sql`${suppliers.nextItemSeq} + ${count}`, updatedAt: new Date() })
    .where(eq(suppliers.id, supplierId))
    .returning({ prefix: suppliers.codePrefix, nextSeq: suppliers.nextItemSeq });

  if (!row) throw new Error(`No existe la proveedora ${supplierId}`);
  const first = row.nextSeq - count;
  return Array.from({ length: count }, (_, i) => formatItemCode(row.prefix, first + i));
}
