import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { suppliers, type Supplier } from "@/db/schema";
import { SESSION_COOKIE, sessionCookieOptions, signSessionToken, verifySessionToken } from "./session-token";

export type Session = {
  supplierId: number;
  role: "owner" | "employee";
  name: string;
  prefix: string;
};

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function createSession(supplier: Supplier): Promise<void> {
  const token = await signSessionToken({
    sub: String(supplier.id),
    role: supplier.role,
    name: supplier.displayName,
    prefix: supplier.codePrefix,
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, sessionCookieOptions);
}

/** Otros `IDLE_TIMEOUT_SECONDS` para una sesión que sigue viva. false si ya había vencido. */
export async function refreshSession(): Promise<boolean> {
  const session = await getSession();
  if (!session) return false;
  const jar = await cookies();
  jar.set(
    SESSION_COOKIE,
    await signSessionToken({
      sub: String(session.supplierId),
      role: session.role,
      name: session.name,
      prefix: session.prefix,
    }),
    sessionCookieOptions,
  );
  return true;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;
  return {
    supplierId: Number(payload.sub),
    role: payload.role as Session["role"],
    name: payload.name as string,
    prefix: payload.prefix as string,
  };
}

/**
 * Sesión + fila fresca de la proveedora. Se relee en cada request a propósito:
 * si alguien queda pausado o le cambian el rol, surte efecto de inmediato
 * sin esperar a que expire su cookie. Los consignantes nunca tienen sesión.
 */
export async function getCurrentSupplier(): Promise<Supplier | null> {
  const session = await getSession();
  if (!session) return null;
  const [row] = await db.select().from(suppliers).where(eq(suppliers.id, session.supplierId));
  if (!row || row.status !== "active" || row.role === "consignor") return null;
  return row;
}

/**
 * Para páginas dentro de (app): el layout y la página se pintan a la vez, así que
 * la página no puede suponer que el layout ya mandó al login a quien no tiene sesión.
 */
export async function requireSupplier(): Promise<Supplier> {
  const supplier = await getCurrentSupplier();
  if (!supplier) redirect("/login");
  return supplier;
}

/** "  Adrian " y "adrian" son el mismo usuario. */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Minúsculas, números, punto, guion y guion bajo; de 3 a 40. */
export function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,40}$/.test(username);
}

export async function verifyLogin(username: string, password: string): Promise<Supplier | null> {
  const [row] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.username, normalizeUsername(username)));
  if (!row || row.status === "left" || row.role === "consignor" || !row.passwordHash) {
    // Se gasta el mismo tiempo aunque el usuario no exista, para no revelar cuáles sí.
    await bcrypt.compare(password, "$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin");
    return null;
  }
  return (await bcrypt.compare(password, row.passwordHash)) ? row : null;
}

export function isOwner(supplier: Pick<Supplier, "role">): boolean {
  return supplier.role === "owner";
}
