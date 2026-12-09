@echo off
rem Daily database + storage backup (scripts\backup-db.mjs).
rem Run by the "SchoolSystem-Backup" scheduled task every day at 03:00 (JST) and also at boot if a run was missed.
rem Output: backups\<YYYYMMDD-HHmmss>\  Log: logs\backup.log  Retention: BACKUP_KEEP_DAYS in .env.local (default 30).
cd /d "%~dp0.."
if not exist logs mkdir logs
"C:\Program Files\nodejs\node.exe" scripts\backup-db.mjs >> logs\backup.log 2>&1
exit /b %errorlevel%
