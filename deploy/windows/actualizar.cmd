@echo off
rem Actualiza Petite Sunshine desde git con doble clic (corre update-from-git.ps1).
rem Copia este archivo al Escritorio del servidor y usalo desde ahi: si corre
rem dentro del clon, el "git pull" lo puede reemplazar mientras se ejecuta.
rem Pide permisos de Administrador solo y la ventana nunca se cierra sola, para
rem que siempre se pueda leer si salio bien o que fallo.
setlocal

rem Donde esta el clon del repositorio en el servidor (el LEEME sugiere C:\src).
set "REPO=C:\deploy\petite_sunshine"
if not exist "%REPO%\deploy\windows\update-from-git.ps1" set "REPO=C:\src\petite_sunshine"

rem fltmc solo responde como Administrador ("net session" falla en algunos Windows).
fltmc >nul 2>&1
if not errorlevel 1 goto admin

if "%~1"=="--elevado" (
    echo No se pudieron obtener permisos de Administrador.
    pause
    exit /b 1
)
echo Pidiendo permisos de Administrador...
rem Se vuelve a abrir como Administrador dentro de "cmd /k": esa ventana queda
rem abierta pase lo que pase. [char]34 son comillas, para no pelear con las de cmd.
set "SELF=%~f0"
powershell -NoProfile -Command "$q=[char]34; try { Start-Process -FilePath $env:ComSpec -ArgumentList ('/k ' + $q + $q + $env:SELF + $q + ' --elevado' + $q) -Verb RunAs -ErrorAction Stop } catch { Write-Host $_; exit 1 }"
if errorlevel 1 (
    echo.
    echo No se aceptaron los permisos de Administrador. No se actualizo nada.
    pause
)
exit /b

:admin
if not exist "%REPO%\deploy\windows\update-from-git.ps1" (
    echo No encuentro el repositorio en %REPO%.
    echo Revisa la seccion "Actualizar con git" de deploy\windows\LEEME.md.
    pause
    exit /b 1
)

cd /d "%REPO%"
rem Todo lo que sale en pantalla queda tambien en logs\actualizar.log, por si la
rem ventana se cierra antes de poder leerla.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Transcript -Path 'C:\PetiteSunshine\logs\actualizar.log' -Append | Out-Null; $ok = $true; try { & '.\deploy\windows\update-from-git.ps1' } catch { Write-Host $_ -ForegroundColor Red; $ok = $false } finally { Stop-Transcript | Out-Null }; if (-not $ok) { exit 1 }"
if errorlevel 1 (
    echo.
    echo *** La actualizacion FALLO. Lee el mensaje de arriba antes de cerrar. ***
) else (
    echo.
    echo Listo: Petite Sunshine quedo actualizado.
)
echo.
pause
