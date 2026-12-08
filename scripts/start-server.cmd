@echo off
rem Production Next.js server on port 3000 (proxied by Caddy).
rem Run by the "SchoolSystem-App" scheduled task at boot. Restarts the app 5s after any exit.
cd /d "%~dp0.."
if not exist logs mkdir logs
set NODE_ENV=production
:loop
echo [%date% %time%] starting next on port 3000>> logs\server.log
"C:\Program Files\nodejs\node.exe" node_modules\next\dist\bin\next start -p 3000 >> logs\server.log 2>&1
echo [%date% %time%] next exited with code %errorlevel%, restarting in 5s>> logs\server.log
timeout /t 5 /nobreak > nul
goto loop
