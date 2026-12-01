import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Producción en Windows Server: build autocontenido (server.js + lo mínimo de
  // node_modules) que se arma con deploy/build-windows.sh. No afecta `next dev`.
  output: "standalone",
  // Pruebas por Tor: el servicio oculto apunta al puerto 3002. Sin esto, el
  // servidor de desarrollo bloquea sus propios recursos al abrirse desde la .onion.
  // Pruebas por túnel de Cloudflare (`cloudflared tunnel --url http://localhost:3002`):
  // la URL cambia en cada arranque, por eso el comodín.
  // Orígenes extra (p. ej. la .onion) van en DEV_ORIGINS del .env, separados
  // por coma, para no publicarlos en el repo.
  allowedDevOrigins: [
    "*.trycloudflare.com",
    ...(process.env.DEV_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean) ?? []),
  ],
  // Las fotos se escriben en una ruta que se decide en tiempo de ejecución, lo
  // que hace que el empaquetador rastree el proyecto entero "por si acaso".
  // Esto recorta lo que se acaba copiando al build.
  outputFileTracingExcludes: {
    // Ojo: estos patrones también se aplican dentro de node_modules, así que
    // nada genérico como "dist" o "src" (rompería pg). Lo demás de la raíz lo
    // quita deploy/build-windows.sh.
    "*": [
      "./uploads/**",
      "./.next/cache/**",
      "./src/db/migrations/**",
      "./.git/**",
      "./.env*",
      "./petite-sunshine-windows/**",
    ],
  },
  experimental: {
    // Las fotos se redimensionan en el teléfono antes de subirse; este límite
    // es solo la red de seguridad para un lote de varias fotos a la vez.
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;
