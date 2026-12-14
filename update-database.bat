@echo off
REM ============================================================
REM  JEEVA - one-click database update (safe, non-destructive)
REM  Use after pulling/receiving new code, or if admin shows
REM  "Database update required" / "Unable to sign in".
REM  It NEVER deletes data (uses "prisma migrate deploy").
REM ============================================================
setlocal
cd /d "%~dp0"

echo.
echo [JEEVA] Make sure the dev server is STOPPED (Ctrl+C in its window) before continuing.
pause

where docker >nul 2>nul
if %errorlevel%==0 (
  echo [JEEVA] Starting local PostgreSQL ...
  docker compose up -d db
  timeout /t 5 /nobreak >nul
)

echo [JEEVA] Applying new database migrations ...
call npx prisma migrate deploy
if errorlevel 1 (
  echo.
  echo [JEEVA] Migration FAILED. Your data was not deleted. Copy the error above and send it for help.
  pause & exit /b 1
)

echo [JEEVA] Regenerating Prisma client ...
call npx prisma generate
if errorlevel 1 (
  echo.
  echo [JEEVA] Generate failed. Close ALL Node.js processes (Task Manager) and run this file again.
  pause & exit /b 1
)

call npm run db:constraints

echo.
echo [JEEVA] Database is up to date. Start the site with:  npm run dev   (or start-jeeva.bat)
pause
endlocal
