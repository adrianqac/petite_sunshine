import { getSession } from "@/lib/auth";
import { buildTemplate } from "@/lib/import-sheet";

export async function GET() {
  if (!(await getSession())) return new Response("No autorizado", { status: 401 });

  const file = await buildTemplate();
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="plantilla-prendas.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
