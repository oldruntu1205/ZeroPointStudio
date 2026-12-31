@echo off
rem Stop the Toonflow server listening on TOONFLOW_SERVER_PORT (default 3100).
setlocal enabledelayedexpansion
set "PORT=3100"
if not "%1"=="" set "PORT=%1"
set "FOUND="
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:"TCP.*:%PORT% .*LISTENING"') do (
  echo killing pid %%p
  taskkill /PID %%p /F
  set "FOUND=1"
)
if not defined FOUND echo no listener on port %PORT%
if exist "%~dp0.runtime\indexTts\stopIndexTts.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0.runtime\indexTts\stopIndexTts.ps1"
