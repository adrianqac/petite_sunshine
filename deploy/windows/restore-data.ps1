<#
  Carga un respaldo (.dump de pg_dump) en la base de Petite Sunshine,
  REEMPLAZANDO lo que haya. Antes saca un respaldo de lo actual.

  Uso, en PowerShell como Administrador, desde la carpeta donde está este script:
    powershell -ExecutionPolicy Bypass -File .\restore-data.ps1 -DumpFile .\petite-sunshine.dump
#>
param(
    [Parameter(Mandatory = $true)][string]$DumpFile,
    [string]$InstallDir = 'C:\PetiteSunshine'
)

. "$PSScriptRoot\common.ps1"
Assert-Admin
Assert-Node

$DumpFile = (Resolve-Path $DumpFile).Path
if (-not (Test-Path "$InstallDir\.env")) { throw "No hay instalación en $InstallDir. Corre install.ps1 primero." }
$pgRestore = Find-PgBin 'pg_restore.exe'
$vars = Read-EnvFile "$InstallDir\.env"

Write-Host '==> Respaldo de lo que hay ahora (por si acaso)'
& "$InstallDir\backup.ps1" -InstallDir $InstallDir

Write-Host '==> Deteniendo la app'
Stop-App $InstallDir

Write-Host "==> Cargando $DumpFile"
& $pgRestore --clean --if-exists --no-owner --no-privileges --single-transaction `
    --dbname="$($vars['DATABASE_URL'])" "$DumpFile"
if ($LASTEXITCODE -ne 0) {
    Start-ScheduledTask -TaskName $TaskName
    throw 'pg_restore falló; la base quedó como estaba (todo o nada).'
}

Write-Host '==> Aplicando migraciones pendientes'
Invoke-Node $InstallDir @("tools\migrate.mjs", "tools\migrations")

Write-Host '==> Arrancando'
Start-ScheduledTask -TaskName $TaskName
Wait-AppHealthy
Write-Host "`nDatos cargados. Las cuentas y contraseñas ahora son las de la base que se cargó."
