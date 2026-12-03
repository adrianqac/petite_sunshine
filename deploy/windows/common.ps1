# Funciones compartidas por install.ps1, update.ps1 y backup.ps1.

$ErrorActionPreference = 'Stop'
$TaskName = 'PetiteSunshine'
$BackupTaskName = 'PetiteSunshine-Respaldo'
$AppPort = 3002

function Assert-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    $p = New-Object Security.Principal.WindowsPrincipal($id)
    if (-not $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Abre PowerShell como Administrador y vuelve a correr este script.'
    }
}

function Assert-Node {
    $node = Get-Command node -ErrorAction SilentlyContinue
    if (-not $node) { throw 'No encuentro Node.js. Instala Node.js 22 LTS (x64) y abre una nueva ventana de PowerShell.' }
    $v = (& node -v).TrimStart('v').Split('.')
    if ([int]$v[0] -lt 20 -or ([int]$v[0] -eq 20 -and [int]$v[1] -lt 9)) {
        throw "Node.js $(& node -v) es muy viejo: se necesita 20.9 o más nuevo (recomendado 22 LTS)."
    }
    Write-Host "Node.js $(& node -v) OK"
}

function Find-PgBin([string]$exe) {
    $found = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\$exe" -ErrorAction SilentlyContinue |
        Sort-Object { [int]($_.Directory.Parent.Name -replace '\D.*$', '') } -Descending |
        Select-Object -First 1
    if (-not $found) { throw "No encuentro $exe. Instala PostgreSQL 16 para Windows (EDB) primero." }
    return $found.FullName
}

function New-Secret([int]$bytes) {
    $buf = New-Object byte[] $bytes
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buf)
    return -join ($buf | ForEach-Object { $_.ToString('x2') })
}

# UTF-8 sin BOM: con BOM, Node leería la primera variable con un carácter invisible.
function Write-Utf8NoBom([string]$path, [string]$text) {
    [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding($false)))
}

function Read-EnvFile([string]$path) {
    $vars = @{}
    foreach ($line in Get-Content $path) {
        if ($line -match '^\s*#' -or $line -notmatch '=') { continue }
        $i = $line.IndexOf('=')
        $vars[$line.Substring(0, $i).Trim()] = $line.Substring($i + 1).Trim()
    }
    return $vars
}

function Invoke-Node([string]$installDir, [string[]]$nodeArgs) {
    Push-Location $installDir
    try {
        & node "--env-file=$installDir\.env" @nodeArgs
        if ($LASTEXITCODE -ne 0) { throw "Falló: node $($nodeArgs -join ' ')" }
    } finally { Pop-Location }
}

function Stop-App([string]$installDir) {
    $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($task) { Stop-ScheduledTask -TaskName $TaskName }
    # Por si quedó algún node huérfano de esta instalación.
    $serverJs = Join-Path $installDir 'app\server.js'
    Get-CimInstance Win32_Process -Filter "Name = 'node.exe' OR Name = 'cmd.exe'" |
        Where-Object { $_.CommandLine -and ($_.CommandLine -like "*$serverJs*" -or $_.CommandLine -like "*$installDir\run.cmd*") } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
}

function Wait-AppHealthy {
    Write-Host -NoNewline 'Esperando a que la app responda'
    for ($i = 0; $i -lt 30; $i++) {
        try {
            $r = Invoke-WebRequest "http://127.0.0.1:$AppPort/login" -UseBasicParsing -TimeoutSec 5
            if ($r.StatusCode -eq 200) { Write-Host ' OK'; return }
        } catch { }
        Write-Host -NoNewline '.'
        Start-Sleep -Seconds 2
    }
    Write-Host ''
    throw "La app no respondió en http://127.0.0.1:$AppPort. Revisa logs\app.log."
}
