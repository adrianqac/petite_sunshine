/**
 * Alta de una cuenta del personal. Uso:
 *   npm run db:add-supplier -- --nombre "María López" --usuario maria \
 *      --prefijo MA --password secreta --rol employee
 * `--rol`: employee (default) u owner. Los consignantes se dan de alta desde Equipo.
 */
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { suppliers } from "../src/db/schema";
import { isValidPrefix, suggestPrefixes } from "../src/lib/codes";
import { hashPassword, isValidUsername, normalizeUsername } from "../src/lib/auth";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main() {
  const displayName = arg("nombre");
  const rawUsername = arg("usuario");
  const username = rawUsername ? normalizeUsername(rawUsername) : undefined;
  const password = arg("password");
  const role = arg("rol") ?? "employee";
  if (role !== "owner" && role !== "employee") {
    console.error(`Rol inválido: ${role}. Usa employee u owner.`);
    process.exit(1);
  }
  let prefix = arg("prefijo")?.toUpperCase();

  if (!displayName || !username || !password) {
    console.error("Faltan datos: --nombre, --usuario y --password son obligatorios.");
    process.exit(1);
  }
  if (!isValidUsername(username)) {
    console.error(`Usuario inválido: ${username}. De 3 a 40 letras, números, punto, guion o guion bajo.`);
    process.exit(1);
  }
  if (!prefix) {
    prefix = suggestPrefixes(displayName)[0];
    console.log(`Sin --prefijo, se usará el sugerido: ${prefix}`);
  }
  if (!prefix || !isValidPrefix(prefix)) {
    console.error(`Prefijo inválido: ${prefix}. Deben ser 2 o 3 letras.`);
    process.exit(1);
  }

  const taken = await db.select().from(suppliers).where(eq(suppliers.codePrefix, prefix));
  if (taken.length) {
    console.error(`El prefijo ${prefix} ya es de ${taken[0].displayName}. Los prefijos no se reciclan.`);
    process.exit(1);
  }

  const [created] = await db
    .insert(suppliers)
    .values({
      codePrefix: prefix,
      displayName,
      username,
      passwordHash: await hashPassword(password),
      role,
    })
    .returning();

  console.log(`Alta lista: ${created.displayName} (${created.codePrefix}) · ${role}`);
  if (role === "owner") console.log(`Administrador. Su stock propio empieza en ${created.codePrefix}-0001`);
  else console.log("Empleado: vende y da de alta prendas, no ve dinero.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
