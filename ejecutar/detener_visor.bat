@echo off
setlocal
title Visor SIG - detener
rem Detiene el servidor local del Visor SIG iniciado con iniciar_visor.bat

set "PUERTO=8765"
set "DETENIDO="

for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":%PUERTO% .*LISTENING"') do (
  taskkill /PID %%p /F >nul 2>nul && set "DETENIDO=1"
)
taskkill /FI "WINDOWTITLE eq Visor SIG - servidor*" /F >nul 2>nul

echo.
if defined DETENIDO (
  echo  El Visor SIG se detuvo correctamente.
) else (
  echo  El Visor SIG no estaba en ejecucion.
)
echo.
timeout /t 4 >nul
exit /b 0
