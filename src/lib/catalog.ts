/**
 * Vocabulario fijo del inventario. Mantenerlo corto evita que cada quien invente el suyo.
 * Los valores se guardan así en la base; cómo se leen en cada idioma está en
 * `src/lib/i18n/messages/catalog.ts`. Los `label` de aquí son los que acepta el Excel.
 */

export const CATEGORIES = [
  "Blusa",
  "Camisa",
  "Playera",
  "Suéter",
  "Sudadera",
  "Chamarra",
  "Abrigo",
  "Vestido",
  "Falda",
  "Pantalón",
  "Jeans",
  "Short",
  "Conjunto",
  "Ropa deportiva",
  "Zapatos",
  "Bolsa",
  "Accesorio",
  "Otro",
] as const;

/** Para quién es la prenda. Los valores guardados siguen siendo "mujer" y "hombre",
 * pero en pantalla, etiquetas y Excel se leen como Niña y Niño. El orden es el de
 * los filtros y los selects. */
export const GENDERS = [
  { value: "mujer", label: "Niña" },
  { value: "hombre", label: "Niño" },
] as const;

export type Gender = (typeof GENDERS)[number]["value"];

export function isGender(value: unknown): value is Gender {
  return GENDERS.some((g) => g.value === value);
}

export const SIZES = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "24",
  "26",
  "28",
  "30",
  "32",
  "34",
  "Unitalla",
] as const;

/**
 * Tallas en español (y otras formas de escribirlas) → la forma de `SIZES`. Las
 * claves van en mayúsculas y sin espacios, puntos ni guiones.
 */
const SIZE_ALIASES: Record<string, (typeof SIZES)[number]> = {
  ECH: "XS",
  XCH: "XS",
  EXTRACHICA: "XS",
  EXTRASMALL: "XS",
  CH: "S",
  CHICA: "S",
  CHICO: "S",
  SMALL: "S",
  MED: "M",
  MEDIANA: "M",
  MEDIANO: "M",
  MEDIUM: "M",
  G: "L",
  GDE: "L",
  GRANDE: "L",
  LARGE: "L",
  EG: "XL",
  XG: "XL",
  EXTRAGRANDE: "XL",
  EXTRALARGE: "XL",
  EEG: "XXL",
  XXG: "XXL",
  "2XG": "XXL",
  "2XL": "XXL",
  UNITALLA: "Unitalla",
  UNICA: "Unitalla",
  TALLAUNICA: "Unitalla",
  ONESIZE: "Unitalla",
  OS: "Unitalla",
};

/**
 * Una talla escrita como sea ("ch", "S", "s.", "eg", "Única") a una sola forma,
 * para que "CH" y "S" no queden como dos tallas distintas al buscar o filtrar.
 * Lo que no reconoce (tallas de niño, de calzado…) se queda como se escribió.
 */
export function normalizeSize(raw: string): string {
  const value = raw.trim();
  const key = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[\s.\-_]/g, "");
  const canonical = SIZES.find((s) => s.toUpperCase() === key);
  return canonical ?? SIZE_ALIASES[key] ?? value;
}

export const CONDITIONS = [
  { value: "nuevo_con_etiqueta", label: "Nuevo con etiqueta" },
  { value: "como_nuevo", label: "Como nuevo" },
  { value: "muy_bueno", label: "Muy buen estado" },
  { value: "bueno", label: "Buen estado" },
  { value: "con_detalles", label: "Con detalles" },
] as const;
