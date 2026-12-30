@echo off
cd /d "%~dp0"
set "PORT=17430"
powershell.exe -NoProfile -Command "try { Invoke-WebRequest 'http://127.0.0.1:17430/api/session' -TimeoutSec 2 -UseBasicParsing | Out-Null; Start-Process 'http://127.0.0.1:17430/'; exit 0 } catch { exit 1 }"
if not errorlevel 1 exit /b 0
node server.mjs --open
pause
