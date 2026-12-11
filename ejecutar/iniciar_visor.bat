@echo off
setlocal
title Visor SIG - iniciar
rem Inicia el Visor de riesgo por incendios en http://localhost:8765
rem y lo abre en el navegador. Para cerrarlo usa detener_visor.bat

set "PUERTO=8765"
cd /d "%~dp0.."

rem Si el visor ya esta en ejecucion, solo se abre el navegador.
netstat -ano | findstr /r /c:":%PUERTO% .*LISTENING" >nul 2>nul && goto abrir

rem Busca Python 3 (lanzador "py" o "python").
set "PY="
where py >nul 2>nul && set "PY=py -3"
if defined PY (
  %PY% -c "import http.server" >nul 2>nul || set "PY="
)
if not defined PY (
  where python >nul 2>nul && set "PY=python"
)
if defined PY (
  %PY% -c "import http.server" >nul 2>nul || set "PY="
)
if not defined PY goto sinpython

echo Iniciando el visor...
start "Visor SIG - servidor" /min %PY% -m http.server %PUERTO% --bind 127.0.0.1
timeout /t 2 /nobreak >nul

:abrir
start "" "http://localhost:%PUERTO%/index.html"
echo.
echo  El Visor SIG esta abierto en http://localhost:%PUERTO%
echo  Para cerrarlo, ejecuta detener_visor.bat
echo.
timeout /t 5 >nul
exit /b 0

:sinpython
echo.
echo  No se encontro Python 3. Se abrira el visor directamente desde el archivo.
echo.
start "" "%CD%\index.html"
timeout /t 5 >nul
exit /b 0
