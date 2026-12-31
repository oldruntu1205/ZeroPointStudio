@echo off
rem ZeroPoint AI Studio (Toonflow) portable launcher - all paths relative to this folder.
setlocal
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

rem ---- change the port here if 3100 is taken on this machine ----
set "TOONFLOW_SERVER_PORT=3100"

rem ---- route provider requests through local Clash Verge when its mixed port is listening ----
netstat -ano | findstr /r /c:":7897 .*LISTENING" >nul 2>&1
if not errorlevel 1 (
  set "HTTPS_PROXY=http://127.0.0.1:7897"
  set "HTTP_PROXY=http://127.0.0.1:7897"
  set "https_proxy=http://127.0.0.1:7897"
  set "http_proxy=http://127.0.0.1:7897"
  set "NO_PROXY=localhost,127.0.0.1,::1"
  set "no_proxy=localhost,127.0.0.1,::1"
)

set "PATH=%ROOT%\.runtime\nodeShim;%ROOT%\.runtime\bun;%PATH%"
set "BUN_INSTALL_CACHE_DIR=%ROOT%\.runtime\bunCache"
set "TEMP=%ROOT%\.runtime\tmp"
set "TMP=%ROOT%\.runtime\tmp"
set "TMPDIR=%ROOT%\.runtime\tmp"

if not exist "%ROOT%\.runtime\logs" mkdir "%ROOT%\.runtime\logs"
if not exist "%ROOT%\.runtime\tmp" mkdir "%ROOT%\.runtime\tmp"
if not exist "%ROOT%\.runtime\bunCache" mkdir "%ROOT%\.runtime\bunCache"

if not exist "%ROOT%\.runtime\nodeShim\node.exe" (
  echo [init] node shim missing, running first-time setup...
  rem Use powershell.exe (always present) and a wildcard so the .ps1 name encoding never matters.
  for %%F in ("%ROOT%\*.ps1") do powershell -NoProfile -ExecutionPolicy Bypass -File "%%~fF"
  if errorlevel 1 (
    echo [init] setup failed, abort.
    pause
    exit /b 1
  )
)

cd /d "%ROOT%"
if exist "%ROOT%\.runtime\indexTts\server.py" powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\.runtime\indexTts\startIndexTts.ps1"
echo [start] http://127.0.0.1:%TOONFLOW_SERVER_PORT%
echo [start] log: %ROOT%\.runtime\logs\server.log
echo [start] keep this window open; close it to stop the server.
"%ROOT%\.runtime\bun\bun.exe" run start:server
echo.
echo [stopped] exit code %errorlevel%
pause
