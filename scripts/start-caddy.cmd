@echo off
rem Caddy reverse proxy (bajigaku.link -> 127.0.0.1:3000), using the Caddyfile in the project root.
rem Run by the "SchoolSystem-Caddy" scheduled task at boot. Restarts Caddy 5s after any exit.
cd /d "%~dp0.."
if not exist logs mkdir logs
rem Keep using the Administrator's certificate storage even when running as SYSTEM,
rem so existing Let's Encrypt certificates are reused instead of re-issued.
set XDG_DATA_HOME=C:\Users\Administrator\AppData\Roaming
set XDG_CONFIG_HOME=C:\Users\Administrator\AppData\Roaming
set CADDY_EXE=C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Packages\CaddyServer.Caddy_Microsoft.Winget.Source_8wekyb3d8bbwe\caddy.exe
:loop
echo [%date% %time%] starting caddy>> logs\caddy.log
"%CADDY_EXE%" run --config Caddyfile --adapter caddyfile >> logs\caddy.log 2>&1
echo [%date% %time%] caddy exited with code %errorlevel%, restarting in 5s>> logs\caddy.log
timeout /t 5 /nobreak > nul
goto loop
