import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { getSession } from "@/lib/auth";
import { isSafePhotoName, uploadDir } from "@/lib/uploads";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

/** Las fotos del inventario no son públicas: se sirven solo a quien tiene sesión. */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  if (!(await getSession())) return new Response("No autorizado", { status: 401 });

  const { name } = await ctx.params;
  if (!isSafePhotoName(name)) return new Response("No encontrada", { status: 404 });

  const file = path.join(uploadDir(), name);
  try {
    const info = await stat(file);
    const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
    return new Response(stream, {
      headers: {
        "Content-Type": TYPES[path.extname(name)] ?? "application/octet-stream",
        "Content-Length": String(info.size),
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("No encontrada", { status: 404 });
  }
}
