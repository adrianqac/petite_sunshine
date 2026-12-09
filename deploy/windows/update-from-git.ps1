<#
  Actualiza la instalación a la última versión del repositorio de git, sin zip.
  Corre directo desde el clon del repositorio en el servidor.

  1. git pull de la rama actual (solo avance rápido; nunca mezcla ni pisa nada).
  2. npm ci, pruebas y build de Next.js en el propio servidor.
  3. Arma la misma carpeta que el zip de build-windows.sh (app, tools, scripts).
  4. Le pasa esa carpeta a update.ps1: respaldo de la base, detener la app,
     reemplazar app y tools, migraciones y arrancar.

  Uso, en PowerShell como Administrador, desde la carpeta del clon:
    powershell -ExecutionPolicy Bypass -File .\deploy\windows\update-from-git.ps1

  -StageDir   dónde se arma el paquete (por defecto C:\deploy\petite-sunshine-windows).
  -SkipPull   compila lo que ya está en el clon, sin bajar nada.
  -SkipTests  no corre las pruebas (no recomendado).
#>
param(
    [string]$InstallDir = 'C:\PetiteSunshine',
    # Carpeta intermedia con el mismo contenido que el zip. Ruta corta a propósito:
    # update.ps1 copia node_modules desde aquí y Windows limita las rutas a 260 caracteres.
    [string]$StageDir = 'C:\deploy\petite-sunshine-windows',
    [switch]$SkipPull,
    [switch]$SkipTests
)

. "$PSScriptRoot\common.ps1"
Assert-Admin
Assert-Node

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw 'No encuentro git. Instala Git for Windows (x64) y abre una nueva ventana de PowerShell.'
}
if (-not (Test-Path "$InstallDir\.env")) { throw "No hay instalación en $InstallDir. Usa install.ps1 primero." }

$Repo = (Resolve-Path "$PSScriptRoot\..\..").Path
if ($Repo -eq (Resolve-Path $InstallDir).Path) {
    throw 'El clon del repositorio no puede ser la carpeta de la instalación. Clónalo aparte, p. ej. en C:\src\petite_sunshine.'
}

function Invoke-Checked([string]$what, [scriptblock]$cmd) {
    & $cmd
    if ($LASTEXITCODE -ne 0) { throw "Falló: $what (código $LASTEXITCODE)" }
}

# Copia una carpeta completa. robocopy devuelve 0-7 cuando todo salió bien.
function Copy-Tree([string]$from, [string]$to) {
    robocopy $from $to /E /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Falló la copia de $from a $to (robocopy $LASTEXITCODE)" }
    $global:LASTEXITCODE = 0
}

# Borra una carpeta aunque tenga rutas muy largas: la vacía con robocopy /MIR.
function Remove-Tree([string]$dir) {
    $empty = Join-Path $env:TEMP ("vacio-" + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $empty | Out-Null
    robocopy $empty $dir /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
    Remove-Item $dir, $empty -Recurse -Force
    $global:LASTEXITCODE = 0
}

Push-Location $Repo
try {
    if (-not $SkipPull) {
        Write-Host '==> Bajando la última versión (git pull)'
        # Si alguien editó archivos dentro del clon, mejor detenerse que mezclar a ciegas.
        $dirty = git status --porcelain --untracked-files=no
        if ($dirty) { throw "El clon tiene cambios locales; revísalos con 'git status' antes de actualizar:`n$dirty" }
        Invoke-Checked 'git pull' { git pull --ff-only }
    }
    $version = (Get-Content "$Repo\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
    Write-Host "Versión a instalar: v$version · $(git log -1 --format='%h %s (%ci)')"

    # Lo mismo que build-windows.sh: nada de orígenes de desarrollo en producción.
    $env:DEV_ORIGINS = ''
    $env:NEXT_TELEMETRY_DISABLED = '1'

    Write-Host '==> Instalando dependencias (npm ci)'
    Invoke-Checked 'npm ci' { npm ci --no-audit --no-fund }

    if (-not $SkipTests) {
        Write-Host '==> Pruebas'
        Invoke-Checked 'npm test' { npm test --silent }
    }

    Write-Host '==> Build de Next.js (standalone)'
    Invoke-Checked 'npm run build' { npm run build }

    $Out = $StageDir
    Write-Host "==> Armando $Out"
    # robocopy y no Copy-Item: node_modules tiene rutas de más de 260 caracteres,
    # que Copy-Item de PowerShell 5.1 no siempre maneja.
    if (Test-Path $Out) { Remove-Tree $Out }
    $App = Join-Path $Out 'app'
    Copy-Tree "$Repo\.next\standalone" $App
    Copy-Tree "$Repo\.next\static" "$App\.next\static"
    Copy-Tree "$Repo\public" "$App\public"

    # En el servidor solo hace falta esto; el rastreo de Next puede arrastrar
    # otros archivos del proyecto (ver build-windows.sh). Aquí sharp ya trae los
    # binarios de Windows porque npm ci corrió en Windows.
    $keep = @('server.js', '.next', 'node_modules', 'public', 'package.json')
    Get-ChildItem $App -Force | Where-Object { $keep -notcontains $_.Name } | ForEach-Object {
        if ($_.PSIsContainer) { Remove-Tree $_.FullName } else { Remove-Item $_.FullName -Force }
    }
    if (Test-Path "$App\.next\cache") { Remove-Tree "$App\.next\cache" }

    Write-Host '==> Empaquetando scripts de base de datos'
    Invoke-Checked 'bundle-tools' { node "$Repo\deploy\bundle-tools.mjs" (Join-Path $Out 'tools') }

    Copy-Item "$Repo\deploy\windows\*.ps1", "$Repo\deploy\windows\*.cmd", "$Repo\deploy\windows\LEEME.md" $Out
} finally {
    Pop-Location
}

# De aquí en adelante es idéntico a instalar un zip: respaldo, reemplazo, migraciones, arranque.
& "$Out\update.ps1" -InstallDir $InstallDir
