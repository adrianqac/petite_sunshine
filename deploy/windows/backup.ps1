<#
  Respaldo de la base con pg_dump (formato custom). Guarda los últimos 30.
  Lo corre la tarea "PetiteSunshine-Respaldo" cada noche; también se puede correr a mano.

  Restaurar:  pg_restore --clean --if-exists -d "<DATABASE_URL>" archivo.dump
#>
param(
    [string]$InstallDir = 'C:\PetiteSunshine',
    [int]$Keep = 30
)

. "$PSScriptRoot\common.ps1"

$pgDump = Find-PgBin 'pg_dump.exe'
$vars = Read-EnvFile "$InstallDir\.env"
$dir = Join-Path $InstallDir 'backups'
New-Item -ItemType Directory -Force -Path $dir | Out-Null

$file = Join-Path $dir ("petite-sunshine-{0}.dump" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
& $pgDump --format=custom --no-owner --file="$file" --dbname="$($vars['DATABASE_URL'])"
if ($LASTEXITCODE -ne 0) { throw 'pg_dump falló.' }
Write-Host "Respaldo: $file"

Get-ChildItem $dir -Filter 'petite-sunshine-*.dump' | Sort-Object Name -Descending |
    Select-Object -Skip $Keep | Remove-Item -Force
