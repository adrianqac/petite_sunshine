<#
  Primera instalación de Petite Sunshine en Windows Server.

  Requisitos previos (ver LEEME.md):
    - Node.js 22 LTS x64
    - PostgreSQL 16 x64 (instalador de EDB), con la contraseña del usuario "postgres" a la mano

  Uso, en PowerShell como Administrador, desde la carpeta descomprimida:
    powershell -ExecutionPolicy Bypass -File .\install.ps1
#>
param(
    [string]$InstallDir = 'C:\PetiteSunshine',
    [switch]$Demo
)

. "$PSScriptRoot\common.ps1"
Assert-Admin
Assert-Node

$psql = Find-PgBin 'psql.exe'
Write-Host "PostgreSQL: $psql"

if (Test-Path "$InstallDir\app") {
    throw "Ya hay una instalación en $InstallDir. Para actualizarla usa update.ps1."
}

# --- 1. Copiar archivos -------------------------------------------------------
Write-Host "`n==> Copiando la app a $InstallDir"
New-Item -ItemType Directory -Force -Path $InstallDir, "$InstallDir\data\uploads", "$InstallDir\logs", "$InstallDir\backups" | Out-Null
Copy-Item "$PSScriptRoot\app" "$InstallDir\app" -Recurse
Copy-Item "$PSScriptRoot\tools" "$InstallDir\tools" -Recurse
Copy-Item "$PSScriptRoot\run.cmd", "$PSScriptRoot\common.ps1", "$PSScriptRoot\backup.ps1", "$PSScriptRoot\update.ps1" $InstallDir

# --- 2. Base de datos ---------------------------------------------------------
Write-Host "`n==> Creando la base de datos"
$superPwd = Read-Host 'Contraseña del usuario "postgres" (la que pusiste al instalar PostgreSQL)' -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($superPwd))

function Invoke-Psql([string]$sql) {
    $out = & $psql -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -tAc $sql
    if ($LASTEXITCODE -ne 0) { throw "psql falló (¿contraseña de postgres correcta?)" }
    return $out
}

$dbUser = 'petite_sunshine'
$dbName = 'petite_sunshine'
$dbPwd = New-Secret 24   # solo hexadecimal: no hay que escapar nada

if (Invoke-Psql "SELECT 1 FROM pg_roles WHERE rolname = '$dbUser'") {
    Write-Host "El usuario $dbUser ya existía: se le pone una contraseña nueva."
    Invoke-Psql "ALTER ROLE $dbUser WITH LOGIN PASSWORD '$dbPwd'" | Out-Null
} else {
    Invoke-Psql "CREATE ROLE $dbUser WITH LOGIN PASSWORD '$dbPwd'" | Out-Null
}
if (-not (Invoke-Psql "SELECT 1 FROM pg_database WHERE datname = '$dbName'")) {
    Invoke-Psql "CREATE DATABASE $dbName OWNER $dbUser ENCODING 'UTF8' TEMPLATE template0" | Out-Null
}
Remove-Item Env:\PGPASSWORD

# --- 3. Configuración (.env) --------------------------------------------------
Write-Host "`n==> Escribiendo $InstallDir\.env"
$envText = @"
# Generado por install.ps1 el $(Get-Date -Format 'yyyy-MM-dd HH:mm'). No compartir.
DATABASE_URL=postgres://${dbUser}:${dbPwd}@127.0.0.1:5432/${dbName}
SESSION_SECRET=$(New-Secret 48)
UPLOAD_DIR=$InstallDir\data\uploads
"@
Write-Utf8NoBom "$InstallDir\.env" $envText
# Solo Administradores y SYSTEM pueden leer los secretos.
& icacls "$InstallDir\.env" /inheritance:r /grant:r '*S-1-5-32-544:F' '*S-1-5-18:F' | Out-Null

# --- 4. Migraciones y cuentas iniciales ---------------------------------------
Write-Host "`n==> Aplicando migraciones"
Invoke-Node $InstallDir @("tools\migrate.mjs", "tools\migrations")

Write-Host "`n==> Creando cuentas iniciales"
$seedArgs = @("tools\seed.mjs")
if ($Demo) { $seedArgs += '--demo' }
Invoke-Node $InstallDir $seedArgs

# --- 5. Servicio (tarea programada al iniciar Windows) ------------------------
Write-Host "`n==> Registrando la tarea '$TaskName'"
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$InstallDir\run.cmd`"" -WorkingDirectory $InstallDir
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principal `
    -Settings $settings -Description 'Servidor web de Petite Sunshine (puerto 3002, solo local)' -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Wait-AppHealthy

# --- 6. Respaldo diario de la base --------------------------------------------
Write-Host "`n==> Programando respaldo diario (2:30 a. m.)"
$bAction = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$InstallDir\backup.ps1`" -InstallDir `"$InstallDir`""
$bTrigger = New-ScheduledTaskTrigger -Daily -At '2:30am'
Register-ScheduledTask -TaskName $BackupTaskName -Action $bAction -Trigger $bTrigger -Principal $principal `
    -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -Description 'pg_dump diario de Petite Sunshine' -Force | Out-Null

Write-Host @"

============================================================
 Petite Sunshine quedó instalado y corriendo.

   Local:     http://127.0.0.1:$AppPort   (solo desde este servidor)
   Archivos:  $InstallDir
   Logs:      $InstallDir\logs\app.log
   Respaldos: $InstallDir\backups (diario, se guardan 30)

 Cuentas creadas: "adrian" y "socio", contraseña: cambiar123
 -> CÁMBIALAS en cuanto entres (Perfil).

 Falta: publicar el dominio con Cloudflare Tunnel (LEEME.md, paso 4).
============================================================
"@
