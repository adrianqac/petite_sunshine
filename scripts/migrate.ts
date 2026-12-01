/**
 * Aplica las migraciones de `src/db/migrations` sin drizzle-kit, para producción:
 * se empaqueta en un solo archivo (`migrate.mjs`) que solo necesita Node.
 *
 *   node --env-file=.env migrate.mjs [carpetaDeMigraciones]
 */
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const migrationsFolder = path.resolve(process.argv[2] ?? "./src/db/migrations");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder });
    console.log(`Migraciones aplicadas desde ${migrationsFolder}`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Falló la migración:", err);
  process.exit(1);
});
