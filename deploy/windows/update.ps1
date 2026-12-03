<#
  Actualiza una instalación existente con un paquete nuevo.
  Conserva .env, fotos (data\uploads), logs y respaldos.

  Uso, en PowerShell como Administrador, desde la carpeta del paquete NUEVO:
    powershell -ExecutionPolicy Bypass -File .\update.ps1
#>
param([string]$InstallDir = 'C:\PetiteSunshine')

. "$PSScriptRoot\common.ps1"
Assert-Admin
Assert-Node

if (-not (Test-Path "$InstallDir\.env")) { throw "No hay instalación en $InstallDir. Usa install.ps1." }
if ((Resolve-Path $PSScriptRoot).Path -eq (Resolve-Path $InstallDir).Path) {
    throw 'Corre update.ps1 desde la carpeta del paquete nuevo descomprimido, no desde la instalación.'
}

Write-Host '==> Respaldo de la base antes de actualizar'
& "$PSScriptRoot\backup.ps1" -InstallDir $InstallDir

Write-Host '==> Deteniendo la app'
Stop-App $InstallDir

Write-Host '==> Reemplazando archivos (la versión anterior queda en app.prev)'
Remove-Item "$InstallDir\app.prev", "$InstallDir\tools.prev" -Recurse -Force -ErrorAction SilentlyContinue
Rename-Item "$InstallDir\app" 'app.prev'
Rename-Item "$InstallDir\tools" 'tools.prev'
Copy-Item "$PSScriptRoot\app" "$InstallDir\app" -Recurse
Copy-Item "$PSScriptRoot\tools" "$InstallDir\tools" -Recurse
Copy-Item "$PSScriptRoot\run.cmd", "$PSScriptRoot\common.ps1", "$PSScriptRoot\backup.ps1", "$PSScriptRoot\update.ps1" $InstallDir -Force

Write-Host '==> Aplicando migraciones'
Invoke-Node $InstallDir @("tools\migrate.mjs", "tools\migrations")

Write-Host '==> Arrancando'
Start-ScheduledTask -TaskName $TaskName
Wait-AppHealthy
Write-Host "`nActualizado. Si algo sale mal: detén la tarea, renombra app.prev -> app y restaura el último respaldo de $InstallDir\backups."
