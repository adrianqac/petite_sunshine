import { SignJWT, jwtVerify, type JWTPayload } from "jose";

/**
 * La sesión se cierra tras este tiempo sin actividad: la misma tableta o
 * computadora de la tienda la usan varias personas y no debe quedar abierta.
 * La renueva `IdleLogout` (vía /api/sesion) cada vez que alguien toca la pantalla.
 */
export const IDLE_TIMEOUT_SECONDS = 10 * 60;

export const SESSION_COOKIE = "petite_sunshine_session";

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    throw new Error("SESSION_SECRET falta o es demasiado corto (mínimo 32 caracteres)");
  }
  return new TextEncoder().encode(s);
}

export type SessionClaims = { sub: string; role: string; name: string; prefix: string };

export function signSessionToken({ sub, ...claims }: SessionClaims): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime(`${IDLE_TIMEOUT_SECONDS}s`)
    .sign(secret());
}

/** null si el token no es válido o ya venció por inactividad. */
export async function verifySessionToken(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    // Los tokens de antes de que hubiera cierre por inactividad duraban 30 días.
    if (!payload.iat || !payload.exp || payload.exp - payload.iat > IDLE_TIMEOUT_SECONDS) return null;
    return payload;
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: IDLE_TIMEOUT_SECONDS,
} as const;
