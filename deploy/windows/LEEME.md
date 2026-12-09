# Petite Sunshine en Windows Server 2016

Cómo queda montado:

```
Internet ──HTTPS──▶ Cloudflare ──túnel──▶ cloudflared (servicio de Windows)
                                              │
                                              ▼
                       Petite Sunshine (Node, 127.0.0.1:3002, tarea "PetiteSunshine")
                                              │
                                              ▼
                              PostgreSQL 16 (127.0.0.1:5432)
```

No se abre ningún puerto en el router ni en el firewall: Cloudflare pone el
HTTPS y el túnel sale desde el servidor hacia fuera.

Todo vive en `C:\PetiteSunshine`:

| Carpeta / archivo | Qué es |
| --- | --- |
| `app\` | La aplicación (se reemplaza en cada actualización) |
| `tools\` | Migraciones y scripts de base de datos |
| `.env` | Secretos: conexión a la base y firma de sesiones. **No se comparte** |
| `data\uploads\` | Fotos de las prendas. **Respáldala** junto con la base |
| `backups\` | `pg_dump` diario (2:30 a. m.), se guardan los últimos 30 |
| `logs\app.log` | Bitácora de la app |

---

## 1. Requisitos (una sola vez)

1. **Actualizaciones de Windows** al día (Server 2016 necesita las de TLS 1.2).
2. **Node.js 22 LTS**, instalador `.msi` x64 desde https://nodejs.org. Deja
   marcada la opción de agregarlo al PATH.
3. **PostgreSQL 16**, instalador x64 de EDB desde
   https://www.postgresql.org/download/windows/. Durante la instalación:
   - Anota la contraseña del usuario `postgres`.
   - Puerto: `5432`.
   - Stack Builder no hace falta.

Abre una **nueva** ventana de PowerShell y comprueba que `node -v` diga 22 o
más.

## 2. Copiar el paquete

1. Copia `petite-sunshine-windows.zip` al servidor (arrastrándolo por el
   escritorio remoto, por ejemplo).
2. En PowerShell **como Administrador**, quítale la marca de "descargado de
   internet" y descomprímelo en una ruta corta, porque Windows tiene límite de
   260 caracteres:

   ```powershell
   Unblock-File .\petite-sunshine-windows.zip
   Expand-Archive .\petite-sunshine-windows.zip -DestinationPath C:\deploy -Force
   cd C:\deploy\petite-sunshine-windows
   ```

## 3. Instalar

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

El script pide la contraseña de `postgres` y hace lo siguiente:

1. Crea la base `petite_sunshine` con su propio usuario y una contraseña aleatoria.
2. Genera el `.env` con un `SESSION_SECRET` aleatorio.
3. Aplica las migraciones y crea las cuentas `adrian` y `socio`.
4. Registra la tarea **PetiteSunshine**, que arranca con Windows y se reinicia si se cae.
5. Programa el respaldo diario.

Con `-Demo` agrega además datos de ejemplo. No lo uses en la tienda real.

Para comprobarlo, abre `http://127.0.0.1:3002` en el navegador del servidor y
entra con `adrian` / `cambiar123`. **Cambia las dos contraseñas** desde Perfil.

## 4. Publicar el dominio (Cloudflare Tunnel)

Necesitas que el dominio use los DNS de Cloudflare. El plan gratis alcanza.

1. Entra a https://one.dash.cloudflare.com y ve a **Networks → Tunnels → Create
   a tunnel**. Escoge **Cloudflared** y ponle de nombre `petite-sunshine`.
2. En el entorno escoge **Windows, 64-bit**. Descarga e instala el `.msi` que
   te ofrece y copia el comando que te muestra:

   ```powershell
   cloudflared.exe service install eyJhIjoi...   # tu token
   ```

   Córrelo en PowerShell como Administrador. Esto deja a cloudflared como
   servicio de Windows.
3. En **Public Hostname** configura:
   - Subdominio/dominio: por ejemplo `tienda.tudominio.com`
   - Tipo: `HTTP`
   - URL: `127.0.0.1:3002`. Pon la IP y no `localhost`, porque en Windows
     `localhost` puede ir a IPv6.
4. Abre `https://tienda.tudominio.com` y debería aparecer el login.

> La sesión exige HTTPS en producción. Por eso solo se puede entrar por el
> dominio o por `127.0.0.1` en el propio servidor. Por la IP de la red local
> con `http://` **no** se puede iniciar sesión, y es a propósito.

## Actualizar a una versión nueva

1. En Linux, corre `bash deploy/build-windows.sh`.
2. Copia el zip nuevo al servidor, descomprímelo (paso 2) y corre esto:

```powershell
powershell -ExecutionPolicy Bypass -File .\update.ps1
```

El script respalda la base y detiene la app. Después cambia `app\`, aplica las
migraciones nuevas y vuelve a arrancar. La versión anterior queda en `app.prev\`.

## Actualizar con git (sin zip)

El servidor baja el código del repositorio y lo compila él mismo. La
instalación de `C:\PetiteSunshine` no cambia: `.env`, fotos y respaldos se quedan donde están.

### Preparación (una sola vez)

1. **Git for Windows** (x64) desde https://git-scm.com/download/win. Usa las
   opciones por defecto y abre una **nueva** ventana de PowerShell; `git --version`
   debe responder.
2. **Acceso de solo lectura al repositorio**, que es privado. Lo más seguro es
   una *deploy key*: una llave que solo puede leer este repositorio.

   ```powershell
   ssh-keygen -t ed25519 -C "servidor-petite" -f $HOME\.ssh\id_ed25519 -N '""'
   Get-Content $HOME\.ssh\id_ed25519.pub
   ```

   Copia lo que imprime y pégalo en GitHub, en el repositorio: **Settings →
   Deploy keys → Add deploy key**. Deja **sin** marcar *Allow write access*.
3. **Clonar** en una ruta corta y **aparte** de la instalación:

   ```powershell
   mkdir C:\src; cd C:\src
   git clone git@github.com:adrianqac/petite_sunshine.git
   ```

   La primera vez pregunta si confías en `github.com`: responde `yes`.

### Cada actualización

En PowerShell **como Administrador**:

```powershell
cd C:\src\petite_sunshine
powershell -ExecutionPolicy Bypass -File .\deploy\windows\update-from-git.ps1
```

**Con doble clic:** copia `deploy\windows\actualizar.cmd` al Escritorio del
servidor (una sola vez) y ábrelo cuando haya que actualizar. Pide permisos de
Administrador solo, corre el mismo script y al final espera una tecla para que
se lea si salió bien. Úsalo desde el Escritorio, no desde el clon: el `git pull`
podría reemplazarlo mientras corre.

El script hace lo siguiente:

1. `git pull`. Si alguien editó archivos dentro del clon, se detiene sin tocar nada.
2. Instala dependencias, corre las pruebas y hace el build.
3. Arma el paquete en `C:\deploy\petite-sunshine-windows`, igual que el zip.
4. Corre `update.ps1`: respaldo, reemplazo, migraciones y arranque.

Tarda unos minutos, casi todo en el build. La app sigue atendiendo mientras
compila y solo se detiene durante el reemplazo.

**Nunca edites archivos dentro de `C:\src\petite_sunshine`.** Los cambios se
hacen en tu computadora, se suben con `git push` y en el servidor solo se baja.

## Operación diaria

| Para… | Comando (PowerShell como Administrador) |
| --- | --- |
| Ver si corre | `Get-ScheduledTask PetiteSunshine` (State = Running) |
| Reiniciar | `Stop-ScheduledTask PetiteSunshine; Start-ScheduledTask PetiteSunshine` |
| Ver errores | `Get-Content C:\PetiteSunshine\logs\app.log -Tail 50` |
| Respaldo a mano | `powershell -ExecutionPolicy Bypass -File C:\PetiteSunshine\backup.ps1` |
| Alta de personal | `cd C:\PetiteSunshine; node --env-file=.env tools\add-supplier.mjs --nombre "María López" --usuario maria --prefijo MA --password unaClaveLarga --rol employee` |

**Respaldos fuera del servidor:** de vez en cuando copia `backups\` y
`data\uploads\` a otro lado (USB, nube). Si el disco del servidor muere,
`backups\` muere con él.
