/**
 * Empaqueta los scripts de base de datos (migrate, seed, add-supplier) en
 * archivos .mjs autocontenidos que solo necesitan Node, y copia las migraciones.
 * Lo usan deploy/build-windows.sh (Linux) y deploy/windows/update-from-git.ps1
 * (en el propio servidor), así los dos arman exactamente la misma carpeta tools.
 *
 *   node deploy/bundle-tools.mjs <carpetaTools>
 */
import { build } from "esbuild";
import { cpSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2];
if (!out) {
  console.error("Uso: node deploy/bundle-tools.mjs <carpetaTools>");
  process.exit(1);
}
mkdirSync(out, { recursive: true });

// pg y compañía usan require(); en un bundle ESM hace falta uno de verdad.
const banner = 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);';

for (const script of ["migrate", "seed", "add-supplier"]) {
  await build({
    entryPoints: [path.join(root, "scripts", `${script}.ts`)],
    bundle: true,
    platform: "node",
    target: "node20",
    format: "esm",
    banner: { js: banner },
    external: ["pg-native"],
    outfile: path.join(out, `${script}.mjs`),
    logLevel: "warning",
  });
}

cpSync(path.join(root, "src", "db", "migrations"), path.join(out, "migrations"), { recursive: true });
console.log(`Herramientas listas en ${out}`);
