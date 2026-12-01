/**
 * CSV que abre bien en Excel/Sheets. Las celdas que empiezan con = + - @ se
 * neutralizan: un nombre de cliente tecleado como "=HYPERLINK(...)" no debe
 * ejecutarse como fórmula al abrir el reporte.
 */
function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  // BOM al inicio para que Excel respete los acentos.
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
