import { describe, expect, it } from "vitest";
import writeExcelFile from "write-excel-file/node";
import { duplicateKey, parseItemsSheet, resolveOwner, type Cell, type ImportContext, type OwnerRef } from "../import-items";
import { buildTemplate, looksLikeXlsx, readFirstSheet } from "../import-sheet";

const OWNERS: OwnerRef[] = [
  { id: 1, codePrefix: "AD", displayName: "Adrián" },
  { id: 4, codePrefix: "LU", displayName: "Lucía Pérez" },
  { id: 5, codePrefix: "RO", displayName: "Rosa" },
  { id: 6, codePrefix: "RS", displayName: "Rosa" },
];
const ctx: ImportContext = { ownerId: 1, owners: OWNERS };

const HEAD: Cell[] = ["Título", "Categoría", "Sexo", "Precio", "Talla", "Marca", "Color", "Estado", "Costo", "Notas"];

describe("parseItemsSheet", () => {
  it("lee una fila completa y le da valores por defecto a lo que falta", () => {
    const r = parseItemsSheet([HEAD, ["Blusa azul", "blusa", "Mujer", 250, "M", "Zara", "Azul", "Como nuevo", 80, ""]], ctx);
    expect(r.issues).toEqual([]);
    expect(r.rows).toEqual([
      {
        line: 2,
        title: "Blusa azul",
        category: "Blusa",
        gender: "mujer",
        condition: "como_nuevo",
        priceCents: 25000,
        quantity: 1,
        costCents: 8000,
        size: "M",
        brand: "Zara",
        color: "Azul",
        notes: null,
        supplierId: 1,
      },
    ]);
    const min = parseItemsSheet([HEAD, ["Jeans", "Jeans", "Mujer", "$1,250.50"]], ctx);
    expect(min.rows[0]).toMatchObject({ condition: "muy_bueno", priceCents: 125050, costCents: null, size: null });
  });

  it("reconoce encabezados sin acentos, en otro orden y con asteriscos", () => {
    const r = parseItemsSheet([["PRECIO DE VENTA *", "categoria *", "Prenda *", "Talla de zapato", "GÉNERO"], [100, "Falda", "Falda roja", 3, "dama"]], ctx);
    expect(r.rows[0]).toMatchObject({ title: "Falda roja", category: "Falda", gender: "mujer", priceCents: 10000 });
    expect(r.ignoredColumns).toEqual(["Talla de zapato"]);
  });

  it("lee la cantidad de piezas iguales y rechaza las que no son enteras", () => {
    const r = parseItemsSheet(
      [
        [...HEAD, "Cantidad"],
        ["Orejeras", "Accesorio", "Niña", 120, "", "", "", "", "", "", 10],
        ["Gorro", "Accesorio", "Niña", 90, "", "", "", "", "", "", ""],
        ["Bufanda", "Accesorio", "Niña", 90, "", "", "", "", "", "", "2.5"],
        ["Guantes", "Accesorio", "Niña", 90, "", "", "", "", "", "", 0],
      ],
      ctx,
    );
    expect(r.rows.map((x) => [x.title, x.quantity])).toEqual([["Orejeras", 10], ["Gorro", 1]]);
    expect(r.issues.map((i) => i.line)).toEqual([4, 5]);
  });

  it("lee la plantilla en inglés con valores en inglés y los guarda como en la base", () => {
    const head: Cell[] = ["Title", "Category", "Gender", "Price", "Size", "Brand", "Color", "Condition", "Cost", "Notes", "Consignor"];
    const r = parseItemsSheet(
      [head, ["Blue silk blouse", "Blouse", "Women", 250, "M", "Zara", "Blue", "Like new", 80, "", "LU"], ["Jeans", "Pants", "men", 300]],
      ctx,
    );
    expect(r.issues).toEqual([]);
    expect(r.ignoredColumns).toEqual([]);
    expect(r.rows[0]).toMatchObject({ category: "Blusa", gender: "mujer", condition: "como_nuevo", supplierId: 4 });
    expect(r.rows[1]).toMatchObject({ category: "Pantalón", gender: "hombre", condition: "muy_bueno" });
  });

  it("acepta tallas en español o en inglés y las guarda igual", () => {
    const sizes = ["ch", "S", "s.", "M", "g", "L", "EG", "xl", "eeg", "XXL", "ech", "Única", "unitalla", "6", "10-12"];
    const r = parseItemsSheet([HEAD, ...sizes.map((s) => ["Blusa", "Blusa", "Mujer", 100, s])], ctx);
    expect(r.rows.map((row) => row.size)).toEqual(["S", "S", "S", "M", "L", "L", "XL", "XL", "XXL", "XXL", "XS", "Unitalla", "Unitalla", "6", "10-12"]);
  });

  it("acepta la talla numérica de Excel y celdas de precio con decimales de punto flotante", () => {
    const r = parseItemsSheet([HEAD, ["Pantalón", "Pantalón", "Mujer", 0.1 + 0.2, 28]], ctx);
    expect(r.rows[0]).toMatchObject({ size: "28", priceCents: 30 });
  });

  it("falla entero si falta una columna obligatoria", () => {
    const r = parseItemsSheet([["Título", "Precio"], ["Blusa", 100]], ctx);
    expect(r.fatal).toMatch(/Category/);
  });

  it("falla con archivo vacío o sin prendas", () => {
    expect(parseItemsSheet([], ctx).fatal).toBeTruthy();
    expect(parseItemsSheet([[null, ""]], ctx).fatal).toBeTruthy();
    expect(parseItemsSheet([HEAD], ctx).fatal).toBeTruthy();
  });

  it("rechaza pasar del máximo de filas", () => {
    const many = Array.from({ length: 501 }, () => ["X", "Blusa", "Mujer", 10] as Cell[]);
    expect(parseItemsSheet([HEAD, ...many], ctx).fatal).toMatch(/501/);
  });

  it("reporta cada problema con el número de fila del Excel y no se traga ninguna", () => {
    const r = parseItemsSheet(
      [
        HEAD,
        ["Buena", "Blusa", "Mujer", 100],
        ["", "Blusa", "Mujer", 100],
        ["Sin cat", "Gorro", "Mujer", 100],
        ["Precio malo", "Blusa", "Mujer", "gratis"],
        ["Precio cero", "Blusa", "Mujer", 0],
        ["Estado raro", "Blusa", "Mujer", 100, "", "", "", "Roto"],
        ["Costo malo", "Blusa", "Mujer", 100, "", "", "", "", "abc"],
      ],
      ctx,
    );
    expect(r.rows.map((x) => x.line)).toEqual([2]);
    expect(r.issues.map((i) => i.line)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(r.issues[0].message).toMatch(/título/);
    expect(r.issues[1].message).toMatch(/Gorro/);
  });

  it("lee el sexo con sinónimos y rechaza lo que no reconoce", () => {
    const rows = ["Hombre", "caballero", "H", "Dama", "femenino", "M", ""].map((g) => ["X", "Blusa", g, 10] as Cell[]);
    const r = parseItemsSheet([HEAD, ...rows], ctx);
    expect(r.rows.map((x) => x.gender)).toEqual(["hombre", "hombre", "hombre", "mujer", "mujer"]);
    expect(r.issues.map((i) => i.message)).toEqual([expect.stringMatching(/"M" no existe/), "falta el sexo (Girl o Boy)"]);
  });

  it("acepta Niña/Niño y Girl/Boy, y sigue aceptando los nombres viejos", () => {
    const rows = ["Niña", "niñas", "Girl", "girls", "Niño", "NIÑOS", "Boy", "boys", "Women", "Men"].map((g) => ["X", "Blusa", g, 10] as Cell[]);
    const r = parseItemsSheet([HEAD, ...rows], ctx);
    expect(r.issues).toEqual([]);
    expect(r.rows.map((x) => x.gender)).toEqual([
      "mujer", "mujer", "mujer", "mujer", "hombre", "hombre", "hombre", "hombre", "mujer", "hombre",
    ]);
  });

  it("sin columna Sexo el archivo no se lee", () => {
    expect(parseItemsSheet([["Título", "Categoría", "Precio"], ["A", "Blusa", 10]], ctx).fatal).toMatch(/Gender/);
  });

  it("salta filas totalmente vacías pero conserva la numeración real", () => {
    const r = parseItemsSheet([HEAD, [], ["A", "Blusa", "Mujer", 10], [null, null], ["B", "Blusa", "Mujer", 20]], ctx);
    expect(r.rows.map((x) => x.line)).toEqual([3, 5]);
  });

  it("marca los textos demasiado largos en vez de truncarlos en silencio", () => {
    const r = parseItemsSheet([HEAD, ["x".repeat(121), "Blusa", "Mujer", 10, "y".repeat(17)]], ctx);
    expect(r.issues[0].message).toMatch(/título/);
    expect(r.issues[0].message).toMatch(/talla/);
  });

  it("sin columna Consignante, toda la carga entra a nombre del dueño elegido", () => {
    const r = parseItemsSheet([HEAD, ["A", "Blusa", "Mujer", 10], ["B", "Blusa", "Mujer", 20]], { ownerId: 7, owners: OWNERS });
    expect(r.rows.map((x) => x.supplierId)).toEqual([7, 7]);
  });

  it("la columna Consignante manda por fila, y vacía cae en el dueño elegido", () => {
    const head = [...HEAD, "Consignante"];
    const r = parseItemsSheet(
      [head, ["A", "Blusa", "Mujer", 10, ...Array(6).fill(null), "lu"], ["B", "Blusa", "Mujer", 20, ...Array(6).fill(null), "  lucia perez "], ["C", "Blusa", "Mujer", 30]],
      ctx,
    );
    expect(r.issues).toEqual([]);
    expect(r.rows.map((x) => x.supplierId)).toEqual([4, 4, 1]);
  });

  it("sin dueño elegido, cada fila tiene que decir de quién es", () => {
    const head = [...HEAD, "Consignante"];
    const r = parseItemsSheet([head, ["A", "Blusa", "Mujer", 10, ...Array(6).fill(null), "RO"], ["B", "Blusa", "Mujer", 20]], { ownerId: null, owners: OWNERS });
    expect(r.rows.map((x) => x.supplierId)).toEqual([5]);
    expect(r.issues).toEqual([{ line: 3, message: expect.stringMatching(/falta el consignante/) }]);
  });

  it("un consignante desconocido es error de la fila, no se adivina", () => {
    const head = [...HEAD, "Consignante"];
    const r = parseItemsSheet([head, ["A", "Blusa", "Mujer", 10, ...Array(6).fill(null), "Marta"]], ctx);
    expect(r.rows).toEqual([]);
    expect(r.issues[0].message).toMatch(/"Marta" no existe/);
  });
});

describe("resolveOwner", () => {
  it("encuentra por prefijo o por nombre sin importar mayúsculas ni acentos", () => {
    expect(resolveOwner("lu", OWNERS)).toEqual({ id: 4 });
    expect(resolveOwner("LUCIA PÉREZ", OWNERS)).toEqual({ id: 4 });
  });
  it("si dos comparten nombre, pide el prefijo", () => {
    expect(resolveOwner("rosa", OWNERS)).toEqual({ error: expect.stringMatching(/RO, RS/) });
    expect(resolveOwner("RS", OWNERS)).toEqual({ id: 6 });
  });
});

describe("duplicateKey", () => {
  const base = { supplierId: 1, title: "Blusa Azul", size: "M", brand: "Zara", priceCents: 25000 };
  it("ignora mayúsculas, acentos y espacios", () => {
    expect(duplicateKey(base)).toBe(duplicateKey({ ...base, title: " blusa  azúl ", brand: "ZARA" }));
  });
  it("distingue por dueño y por precio", () => {
    expect(duplicateKey(base)).not.toBe(duplicateKey({ ...base, supplierId: 2 }));
    expect(duplicateKey(base)).not.toBe(duplicateKey({ ...base, priceCents: 30000 }));
  });
});

describe("archivos .xlsx reales", () => {
  it("la plantilla es un xlsx válido y su hoja de datos solo trae encabezados", async () => {
    const buf = await buildTemplate();
    expect(looksLikeXlsx(buf)).toBe(true);
    const sheet = await readFirstSheet(buf);
    expect(sheet).toHaveLength(1);
    expect(sheet[0][0]).toBe("Title");
    // Y con la plantilla tal cual, el parser dice que no hay prendas: no importa el ejemplo por accidente.
    expect(parseItemsSheet(sheet, ctx).fatal).toMatch(/ninguna prenda/);
  });

  it("escribe y vuelve a leer prendas con números, texto y celdas vacías", async () => {
    const buf = await writeExcelFile([
      { sheet: "Prendas", data: [HEAD.map((v) => ({ value: v as string })), [{ value: "Vestido floral" }, { value: "Vestido" }, { value: "Mujer" }, { value: 399.5 }, { value: "S" }]] },
    ]).toBuffer();
    const r = parseItemsSheet(await readFirstSheet(buf), ctx);
    expect(r.issues).toEqual([]);
    expect(r.rows[0]).toMatchObject({ title: "Vestido floral", category: "Vestido", priceCents: 39950, size: "S" });
  });

  it("no toma por xlsx un archivo cualquiera", () => {
    expect(looksLikeXlsx(Buffer.from("titulo,precio\nblusa,10"))).toBe(false);
  });
});
