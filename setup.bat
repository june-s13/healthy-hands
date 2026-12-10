@echo off
echo === Healthy Hands - Local Installer (Windows) ===
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Error: Node.js 20.19 or newer is required. Install from https://nodejs.org/
  pause
  exit /b 1
)
echo 1/3 Installing dependencies...
call npm install
echo 2/3 Running Vitest unit tests...
call npm run test
echo 3/3 Starting local development server...
call npm run dev
pause
