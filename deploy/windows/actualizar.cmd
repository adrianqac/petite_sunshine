@echo off
rem Actualiza Petite Sunshine desde git con doble clic (corre update-from-git.ps1).
rem Copia este archivo al Escritorio del servidor y usalo desde ahi: si corre
rem dentro del clon, el "git pull" lo puede reemplazar mientras se ejecuta.
rem Pide permisos de Administrador solo; al terminar espera una tecla para que
rem se alcance a leer si todo salio bien.
setlocal

set "REPO=C:\src\petite_sunshine"

rem Sin permisos de Administrador se vuelve a abrir a si mismo pidiendolos.
net session >nul 2>&1
if errorlevel 1 (
    echo Pidiendo permisos de Administrador...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

if not exist "%REPO%\deploy\windows\update-from-git.ps1" (
    echo No encuentro el repositorio en %REPO%.
    echo Revisa la seccion "Actualizar con git" de deploy\windows\LEEME.md.
    pause
    exit /b 1
)

cd /d "%REPO%"
powershell -NoProfile -ExecutionPolicy Bypass -File ".\deploy\windows\update-from-git.ps1"
if errorlevel 1 (
    echo.
    echo *** La actualizacion FALLO. Lee el mensaje de arriba antes de cerrar. ***
) else (
    echo.
    echo Listo: Petite Sunshine quedo actualizado.
)
echo.
pause
