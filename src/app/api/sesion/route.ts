import { refreshSession } from "@/lib/auth";

/**
 * Lo llama `IdleLogout` cuando alguien toca la pantalla: le da a la sesión otros
 * 10 minutos. 401 si ya había vencido, para que la pantalla mande al login.
 */
export async function POST() {
  return new Response(null, { status: (await refreshSession()) ? 204 : 401 });
}
