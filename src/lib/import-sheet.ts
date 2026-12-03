import { readSheet } from "read-excel-file/node";
import writeExcelFile from "write-excel-file/node";
import { CATEGORIES, CONDITIONS, GENDERS, SIZES } from "./catalog";
import type { Cell } from "./import-items";
import { MESSAGES } from "./i18n/messages";

const en = MESSAGES.en.catalog;

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

/** La plantilla va en inglés; el lector acepta también los encabezados en español de archivos viejos. */
export const TEMPLATE_HEADERS = [
  "Title",
  "Category",
  "Gender",
  "Price",
  "Size",
  "Brand",
  "Color",
  "Condition",
  "Cost",
  "Notes",
  "Consignor",
  "Quantity",
] as const;

/** Un .xlsx es un zip: empieza con "PK". Descarta al vuelo renombres de otros formatos. */
export function looksLikeXlsx(buf: Buffer): boolean {
  return buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b;
}

/** Celdas de la primera hoja del archivo. Lanza si el archivo está dañado. */
export async function readFirstSheet(buf: Buffer): Promise<Cell[][]> {
  const data = await readSheet(buf);
  return data as Cell[][];
}

/**
 * Plantilla descargable, en inglés: la primera hoja solo lleva encabezados (lo
 * que se importa) y una segunda hoja explica los valores válidos. Los ejemplos
 * van en la segunda hoja a propósito: si estuvieran en la primera, se importarían.
 */
export async function buildTemplate(): Promise<Buffer> {
  const bold = { fontWeight: "bold" as const };
  const header = TEMPLATE_HEADERS.map((value) => ({ value, ...bold }));

  const help: { value: string; fontWeight?: "bold" }[][] = [
    [{ value: "How to fill in the «Items» sheet", ...bold }],
    [{ value: "Required: Title, Category, Gender and Price. Everything else is optional." }],
    [{ value: "Gender: Girl or Boy." }],
    [{ value: `Size: S, M, L, XL… (Spanish sizes like CH, G or EG work too). Saved as ${SIZES.slice(0, 6).join(", ")}…` }],
    [{ value: "Each row is one item; the system assigns its label code." }],
    [{ value: "Quantity: identical pieces that share one code and label (e.g. 10 identical earmuffs). Empty = 1." }],
    [{ value: "Empty condition = Very good. Cost: only the owner sees it." }],
    [{ value: "Consignor: their prefix (LU) or their name as it appears in Team. Empty = the one you pick when uploading the file." }],
    [{ value: "Up to 500 items per file. This example isn't read, so you don't need to delete it." }],
    [{ value: "" }],
    [{ value: "Example", ...bold }],
    ["Blue silk blouse", "Blouse", "Girl", "250", "M", "Zara", "Blue", "Like new", "80", "", "LU", "1"].map((value) => ({ value })),
    [{ value: "" }],
    [{ value: "Valid categories", ...bold }, { value: "Gender", ...bold }, { value: "Valid conditions", ...bold }],
    ...Array.from({ length: Math.max(CATEGORIES.length, CONDITIONS.length) }, (_, i) => [
      { value: CATEGORIES[i] ? en.category[CATEGORIES[i]] : "" },
      { value: GENDERS[i] ? en.gender[GENDERS[i].value] : "" },
      { value: CONDITIONS[i] ? en.condition[CONDITIONS[i].value] : "" },
    ]),
  ];

  return writeExcelFile([
    { sheet: "Items", data: [header] },
    { sheet: "Instructions", data: help },
  ]).toBuffer();
}
