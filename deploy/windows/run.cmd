@echo off
rem Arranca Petite Sunshine y lo vuelve a levantar si se cae.
rem Lo ejecuta la tarea programada "PetiteSunshine" como SYSTEM al iniciar Windows.
setlocal
set "BASE=%~dp0"
cd /d "%BASE%app"
set NODE_ENV=production
set PORT=3002
rem Solo escucha en la propia máquina: desde fuera se entra por el túnel de Cloudflare.
set HOSTNAME=127.0.0.1
if not exist "%BASE%logs" mkdir "%BASE%logs"

:loop
echo [%date% %time%] Iniciando Petite Sunshine>> "%BASE%logs\app.log"
node --env-file="%BASE%.env" server.js >> "%BASE%logs\app.log" 2>&1
echo [%date% %time%] Se detuvo con codigo %errorlevel%; reinicio en 5 s>> "%BASE%logs\app.log"
rem "timeout" no funciona sin consola; ping sirve de pausa.
ping -n 6 127.0.0.1 >nul
goto loop
