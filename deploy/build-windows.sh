#!/usr/bin/env bash
# Arma el paquete de producción para Windows Server (x64) desde Linux.
#
#   bash deploy/build-windows.sh
#
# Resultado: dist/petite-sunshine-windows.zip, que se copia al servidor y se
# instala con install.ps1 (primera vez) o update.ps1 (actualizaciones).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
# Los orígenes de desarrollo (.onion, etc.) no deben quedar en el build de producción.
export DEV_ORIGINS=

OUT="$ROOT/dist/petite-sunshine-windows"
APP="$OUT/app"
TOOLS="$OUT/tools"

echo "==> Pruebas"
npm test --silent

echo "==> Build de Next.js (standalone)"
npm run build

echo "==> Armando $OUT"
rm -rf "$OUT" "$ROOT/dist/petite-sunshine-windows.zip"
mkdir -p "$APP/.next" "$TOOLS"

cp -a .next/standalone/. "$APP/"
cp -a .next/static "$APP/.next/static"
cp -a public "$APP/public"

# Nunca viajan secretos, datos locales ni el código fuente en el paquete. El
# rastreo de Next puede arrastrar archivos del proyecto (UPLOAD_DIR se decide en
# tiempo de ejecución); en el servidor solo hace falta server.js, .next,
# node_modules, public y package.json.
find "$APP" -mindepth 1 -maxdepth 1 \
  ! -name server.js ! -name .next ! -name node_modules ! -name public ! -name package.json \
  -exec rm -rf {} +
rm -rf "$APP/.next/cache"

# sharp (optimización de imágenes) trae binarios nativos: se cambian los de
# Linux por los de Windows x64.
if [ -d "$APP/node_modules/sharp" ]; then
  echo "==> Cambiando binarios de sharp a win32-x64"
  SHARP_VERSION="$(node -p "require('./node_modules/sharp/package.json').version")"
  TMP="$(mktemp -d)"
  (cd "$TMP" && npm init -y >/dev/null \
    && npm install --no-save --no-audit --no-fund --os=win32 --cpu=x64 "sharp@$SHARP_VERSION" >/dev/null)
  rm -rf "$APP/node_modules/@img"
  mkdir -p "$APP/node_modules/@img"
  cp -a "$TMP/node_modules/@img/." "$APP/node_modules/@img/"
  rm -rf "$TMP"
fi

echo "==> Empaquetando scripts de base de datos"
BANNER='import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);'
for script in migrate seed add-supplier; do
  npx --no-install esbuild "scripts/$script.ts" \
    --bundle --platform=node --target=node20 --format=esm \
    --banner:js="$BANNER" --external:pg-native \
    --outfile="$TOOLS/$script.mjs" --log-level=warning
done
cp -a src/db/migrations "$TOOLS/migrations"

cp deploy/windows/*.ps1 deploy/windows/*.cmd deploy/windows/LEEME.md "$OUT/"
# Windows PowerShell 5.1 lee como ANSI los .ps1 sin BOM (y rompe los acentos);
# cmd.exe necesita CRLF.
for f in "$OUT"/*.ps1 "$OUT"/*.cmd; do
  sed -i 's/\r$//; s/$/\r/' "$f"
done
for f in "$OUT"/*.ps1; do
  printf '\xEF\xBB\xBF' | cat - "$f" > "$f.tmp" && mv "$f.tmp" "$f"
done

echo "==> Comprimiendo"
(cd "$ROOT/dist" && rm -f petite-sunshine-windows.zip && zip -qr petite-sunshine-windows.zip petite-sunshine-windows)

echo
echo "Listo: $ROOT/dist/petite-sunshine-windows.zip ($(du -h "$ROOT/dist/petite-sunshine-windows.zip" | cut -f1))"
