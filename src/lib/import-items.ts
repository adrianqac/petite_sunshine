import { CATEGORIES, CONDITIONS, GENDERS, normalizeSize } from "./catalog";
import { parsePriceToCents } from "./money";
import { MESSAGES, type Messages } from "./i18n/messages";

type SheetMessages = Messages["importing"]["sheet"];

/**
 * Lectura y validación de la hoja de Excel con la que se carga el inventario.
 * No toca la base de datos ni el archivo: recibe las celdas ya leídas, así se
 * puede probar con datos a mano.
 */

export const MAX_IMPORT_ROWS = 500;
/** Tope de piezas iguales por fila: más que eso casi seguro es un error de captura. */
export const MAX_QUANTITY = 999;

export type Cell = string | number | boolean | Date | null | undefined;

export type ImportRow = {
  /** Número de fila en el Excel, para poder decirle a la persona dónde está el problema. */
  line: number;
  title: string;
  category: string;
  gender: string;
  condition: string;
  priceCents: number;
  /** Piezas idénticas que comparten código y etiqueta. 1 si la columna no viene o está vacía. */
  quantity: number;
  costCents: number | null;
  size: string | null;
  brand: string | null;
  color: string | null;
  notes: string | null;
  supplierId: number;
};

export type ImportIssue = { line: number; message: string };

/** Alguien que puede ser dueño de prendas: consignante activo o administrador (stock propio). */
export type OwnerRef = { id: number; codePrefix: string; displayName: string };

export type ImportContext = {
  /**
   * Dueño para las filas que no dicen de quién son (columna Consignante vacía o
   * ausente). null = no se eligió ninguno: entonces cada fila tiene que decirlo.
   */
  ownerId: number | null;
  /** Contra quiénes se resuelve la columna Consignante. */
  owners: OwnerRef[];
  /** Idioma de los problemas que se reportan. Por defecto, español. */
  messages?: SheetMessages;
};

export type ImportParseResult = {
  rows: ImportRow[];
  issues: ImportIssue[];
  /** Columnas del archivo que el sistema no conoce y por eso se ignoraron. */
  ignoredColumns: string[];
  /** Problema que impide leer el archivo entero (falta una columna, hay demasiadas filas…). */
  fatal?: string;
};

/** Minúsculas, sin acentos ni signos: "Precio de venta *" -> "precio de venta". */
export function norm(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

type Field =
  | "title"
  | "category"
  | "gender"
  | "price"
  | "size"
  | "brand"
  | "color"
  | "condition"
  | "cost"
  | "notes"
  | "owner"
  | "quantity";

const HEADER_ALIASES: Record<string, Field> = {
  titulo: "title",
  prenda: "title",
  nombre: "title",
  descripcion: "title",
  articulo: "title",
  categoria: "category",
  tipo: "category",
  sexo: "gender",
  genero: "gender",
  seccion: "gender",
  "hombre o mujer": "gender",
  "nina o nino": "gender",
  "nino o nina": "gender",
  precio: "price",
  "precio de venta": "price",
  "precio venta": "price",
  talla: "size",
  marca: "brand",
  color: "color",
  estado: "condition",
  condicion: "condition",
  costo: "cost",
  "costo de compra": "cost",
  "precio de compra": "cost",
  "lo que costo": "cost",
  notas: "notes",
  observaciones: "notes",
  consignante: "owner",
  dueno: "owner",
  propietario: "owner",
  prefijo: "owner",
  cantidad: "quantity",
  piezas: "quantity",
  existencias: "quantity",
  // La plantilla está en inglés.
  title: "title",
  item: "title",
  name: "title",
  description: "title",
  category: "category",
  type: "category",
  gender: "gender",
  sex: "gender",
  price: "price",
  "sale price": "price",
  size: "size",
  brand: "brand",
  colour: "color",
  condition: "condition",
  cost: "cost",
  "purchase cost": "cost",
  notes: "notes",
  consignor: "owner",
  owner: "owner",
  prefix: "owner",
  quantity: "quantity",
  qty: "quantity",
  pieces: "quantity",
};

/** Con los nombres de la plantilla, que está en inglés. */
const REQUIRED: { field: Field; label: string }[] = [
  { field: "title", label: "Title" },
  { field: "category", label: "Category" },
  { field: "gender", label: "Gender" },
  { field: "price", label: "Price" },
];

const en = MESSAGES.en.catalog;

/** Cada valor se acepta en español (como se guarda) o en inglés (como viene en la plantilla). */
const CATEGORY_BY_NORM = new Map<string, string>(
  CATEGORIES.flatMap((c) => [
    [norm(c), c],
    [norm(en.category[c]), c],
  ]),
);
const CONDITION_BY_NORM = new Map<string, string>(
  CONDITIONS.flatMap((c) => [
    [norm(c.label), c.value],
    [norm(c.value), c.value],
    [norm(en.condition[c.value]), c.value],
  ]),
);

/** "M" no se acepta a propósito: igual podría ser Mujer que Masculino. Los nombres viejos
 * (Mujer, Women…) se siguen aceptando para que los archivos de antes se puedan importar. */
const GENDER_BY_NORM = new Map<string, string>([
  ...GENDERS.map((g) => [norm(g.label), g.value] as [string, string]),
  ["nina", "mujer"],
  ["ninas", "mujer"],
  ["girl", "mujer"],
  ["girls", "mujer"],
  ["nino", "hombre"],
  ["ninos", "hombre"],
  ["boy", "hombre"],
  ["boys", "hombre"],
  ["mujer", "mujer"],
  ["hombre", "hombre"],
  ["dama", "mujer"],
  ["damas", "mujer"],
  ["femenino", "mujer"],
  ["f", "mujer"],
  ["caballero", "hombre"],
  ["caballeros", "hombre"],
  ["masculino", "hombre"],
  ["h", "hombre"],
  ["women", "mujer"],
  ["woman", "mujer"],
  ["female", "mujer"],
  ["ladies", "mujer"],
  ["men", "hombre"],
  ["man", "hombre"],
  ["male", "hombre"],
]);

const MAX = { title: 120, size: 16, brand: 60, color: 40, notes: 500 } as const;

function text(cell: Cell): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) return "";
  return String(cell).trim();
}

function isBlank(cell: Cell): boolean {
  return text(cell) === "";
}

/** Los precios pueden venir como número de Excel o como texto ("$1,250"). */
function moneyCell(cell: Cell): number | null {
  if (typeof cell === "number") {
    if (!Number.isFinite(cell) || cell < 0) return null;
    const cents = Math.round(cell * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  return parsePriceToCents(text(cell));
}

/** Clave para avisar de prendas que parecen repetidas (mismo dueño, prenda, talla, marca y precio). */
export function duplicateKey(r: Pick<ImportRow, "supplierId" | "title" | "size" | "brand" | "priceCents">): string {
  return [r.supplierId, norm(r.title), norm(r.size), norm(r.brand), r.priceCents].join("|");
}

/**
 * Resuelve lo que se escribió en la columna Consignante: el prefijo ("LU") o el
 * nombre tal como está en Equipo, sin importar mayúsculas ni acentos. Nunca
 * adivina: si no hay coincidencia exacta, o el nombre lo comparten dos, es error.
 */
export function resolveOwner(
  raw: string,
  owners: OwnerRef[],
  m: SheetMessages = MESSAGES.es.importing.sheet,
): { id: number } | { error: string } {
  const key = norm(raw);
  const byPrefix = owners.find((o) => norm(o.codePrefix) === key);
  if (byPrefix) return { id: byPrefix.id };
  const byName = owners.filter((o) => norm(o.displayName) === key);
  if (byName.length === 1) return { id: byName[0].id };
  if (byName.length > 1) {
    return { error: m.ambiguousOwner(raw, byName.map((o) => o.codePrefix).join(", ")) };
  }
  return { error: m.unknownOwner(raw) };
}

export function parseItemsSheet(data: Cell[][], ctx: ImportContext): ImportParseResult {
  const m = ctx.messages ?? MESSAGES.es.importing.sheet;
  const empty = (fatal: string): ImportParseResult => ({ rows: [], issues: [], ignoredColumns: [], fatal });

  const headerIndex = data.findIndex((r) => r.some((c) => !isBlank(c)));
  if (headerIndex === -1) return empty(m.empty);

  const columns = new Map<Field, number>();
  const ignoredColumns: string[] = [];
  data[headerIndex].forEach((cell, col) => {
    if (isBlank(cell)) return;
    const field = HEADER_ALIASES[norm(cell)];
    if (!field) ignoredColumns.push(text(cell));
    else if (!columns.has(field)) columns.set(field, col);
  });

  const missing = REQUIRED.filter((r) => !columns.has(r.field)).map((r) => r.label);
  if (missing.length) {
    return empty(m.missingColumns(missing.join(", ")));
  }

  const body = data
    .slice(headerIndex + 1)
    .map((cells, i) => ({ cells, line: headerIndex + i + 2 }))
    .filter(({ cells }) => cells.some((c) => !isBlank(c)));

  if (body.length === 0) return empty(m.noRows);
  if (body.length > MAX_IMPORT_ROWS) return empty(m.tooManyRows(body.length, MAX_IMPORT_ROWS));

  const get = (cells: Cell[], field: Field): Cell => {
    const col = columns.get(field);
    return col === undefined ? null : cells[col];
  };

  const rows: ImportRow[] = [];
  const issues: ImportIssue[] = [];

  for (const { cells, line } of body) {
    const problems: string[] = [];

    const title = text(get(cells, "title"));
    if (!title) problems.push(m.noTitle);
    else if (title.length > MAX.title) problems.push(m.titleTooLong(MAX.title));

    const rawCategory = text(get(cells, "category"));
    const category = CATEGORY_BY_NORM.get(norm(rawCategory));
    if (!rawCategory) problems.push(m.noCategory);
    else if (!category) problems.push(m.badCategory(rawCategory));

    const rawGender = text(get(cells, "gender"));
    const gender = GENDER_BY_NORM.get(norm(rawGender));
    if (!rawGender) problems.push(m.noGender);
    else if (!gender) problems.push(m.badGender(rawGender));

    const priceCents = moneyCell(get(cells, "price"));
    if (isBlank(get(cells, "price"))) problems.push(m.noPrice);
    else if (priceCents === null || priceCents === 0) problems.push(m.badPrice);

    let costCents: number | null = null;
    if (!isBlank(get(cells, "cost"))) {
      costCents = moneyCell(get(cells, "cost"));
      if (costCents === null) problems.push(m.badCost);
    }

    let quantity = 1;
    const rawQuantity = get(cells, "quantity");
    if (!isBlank(rawQuantity)) {
      const n = typeof rawQuantity === "number" ? rawQuantity : Number(text(rawQuantity));
      if (Number.isInteger(n) && n >= 1 && n <= MAX_QUANTITY) quantity = n;
      else problems.push(m.badQuantity(text(rawQuantity), MAX_QUANTITY));
    }

    let condition = "muy_bueno";
    const rawCondition = text(get(cells, "condition"));
    if (rawCondition) {
      const found = CONDITION_BY_NORM.get(norm(rawCondition));
      if (found) condition = found;
      else problems.push(m.badCondition(rawCondition));
    }

    const optional = (field: "size" | "brand" | "color" | "notes"): string | null => {
      const value = text(get(cells, field));
      if (value.length > MAX[field]) problems.push(m.tooLong(field, MAX[field]));
      return value || null;
    };
    let supplierId = ctx.ownerId;
    const rawOwner = text(get(cells, "owner"));
    if (rawOwner) {
      const found = resolveOwner(rawOwner, ctx.owners, m);
      if ("error" in found) problems.push(found.error);
      else supplierId = found.id;
    } else if (supplierId === null) {
      problems.push(m.noOwner);
    }

    const rawSize = optional("size");
    const size = rawSize === null ? null : normalizeSize(rawSize);
    const brand = optional("brand");
    const color = optional("color");
    const notes = optional("notes");

    if (problems.length) {
      issues.push({ line, message: problems.join("; ") });
      continue;
    }
    rows.push({
      line,
      title,
      category: category!,
      gender: gender!,
      condition,
      priceCents: priceCents!,
      quantity,
      costCents,
      size,
      brand,
      color,
      notes,
      supplierId: supplierId!,
    });
  }

  return { rows, issues, ignoredColumns };
}
