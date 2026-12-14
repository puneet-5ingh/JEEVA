@echo off
REM ============================================================
REM  JEEVA - run locally at http://localhost:3000
REM  Safe: uses "prisma migrate deploy" (forward-only, never resets data).
REM  Requires: Node.js 20.11+, Docker Desktop (for the local PostgreSQL).
REM ============================================================
setlocal
cd /d "%~dp0"

where node >nul 2>nul || (echo [JEEVA] Node.js is not installed. Install Node 20 LTS from https://nodejs.org & pause & exit /b 1)

if not exist ".env" (
  echo [JEEVA] .env not found - creating it from .env.example
  copy /y ".env.example" ".env" >nul
  echo [JEEVA] Edit .env and set AUTH_SECRET to a random 32+ character value, then run this file again.
  pause & exit /b 1
)

where docker >nul 2>nul
if %errorlevel%==0 (
  echo [JEEVA] Starting local PostgreSQL on port 5434 ...
  docker compose up -d db || (echo [JEEVA] Docker failed. Is Docker Desktop running? & pause & exit /b 1)
  timeout /t 5 /nobreak >nul
) else (
  echo [JEEVA] Docker not found - assuming your PostgreSQL from DATABASE_URL is already running.
)

if not exist "node_modules" (
  echo [JEEVA] Installing dependencies ...
  call npm ci || (pause & exit /b 1)
)

echo [JEEVA] Applying database migrations (non-destructive) ...
call npx prisma generate || (pause & exit /b 1)
call npx prisma migrate deploy || (echo [JEEVA] Migration failed - database untouched beyond applied steps. & pause & exit /b 1)
call npm run db:constraints

if "%1"=="--seed" (
  echo [JEEVA] Seeding local demo data ...
  call npm run db:seed
)

if "%1"=="--prod" (
  echo [JEEVA] Building production bundle ...
  call npm run build || (pause & exit /b 1)
  start "" http://localhost:3000
  call npm run start
) else (
  start "" http://localhost:3000
  call npm run dev
)
endlocal
