import pkg from "../../package.json";

/**
 * Versión de la app, tomada de package.json. Para subirla: `npm version
 * patch|minor|major --no-git-tag-version`, commit y etiqueta `vX.Y.Z` en git.
 * Se ve en el encabezado de la app y en el inicio de sesión; la imprime la actualización del servidor.
 */
export const APP_VERSION = pkg.version;
