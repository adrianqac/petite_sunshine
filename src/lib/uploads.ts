import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_BYTES = 6 * 1024 * 1024;
const ALLOWED = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export function uploadDir(): string {
  // El bundler no debe intentar resolver esta ruta: se decide en tiempo de ejecución.
  return path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR ?? "./uploads");
}

/** Solo nombres generados por nosotros: corta cualquier intento de salir del directorio. */
export function isSafePhotoName(name: string): boolean {
  return /^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(name);
}

export function photoUrl(name: string): string {
  return `/api/foto/${name}`;
}

/** Foto rechazada. `reason` elige el mensaje en el idioma de quien la subió. */
export class PhotoError extends Error {
  constructor(readonly reason: "format" | "size") {
    super(reason === "format" ? "Formato de imagen no admitido." : "La foto pesa demasiado.");
    this.name = "PhotoError";
  }
}

/** Guarda una foto subida y devuelve el nombre con el que quedó en disco. */
export async function savePhoto(file: File): Promise<string> {
  const ext = ALLOWED.get(file.type);
  if (!ext) throw new PhotoError("format");
  if (file.size > MAX_BYTES) throw new PhotoError("size");

  const dir = uploadDir();
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return name;
}
