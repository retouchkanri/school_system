@echo off
rem Production start script for the VPS (port 3000). Used by the "SchoolSystem" scheduled task.
cd /d "%~dp0.."
if not exist logs mkdir logs
set NODE_ENV=production
"C:\Program Files\nodejs\node.exe" node_modules\next\dist\bin\next start -p 3000 >> logs\server.log 2>&1
