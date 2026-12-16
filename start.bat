@echo off
setlocal
title Codeza
cd /d "%~dp0"

echo.
echo   Codeza: getting everything ready...
echo.

rem --- Tools ---------------------------------------------------------------
where node >nul 2>nul || (echo [x] Node.js is missing. Install version 20 or newer from https://nodejs.org & goto :fail)
where docker >nul 2>nul || (echo [x] Docker is missing. Install Docker Desktop from https://www.docker.com/products/docker-desktop & goto :fail)

rem --- Docker Desktop must be running ---------------------------------------
docker info >nul 2>nul && goto :dockerok
echo [..] Starting Docker Desktop, this can take a minute...
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
set tries=0
:waitdocker
timeout /t 3 /nobreak >nul
docker info >nul 2>nul && goto :dockerok
set /a tries+=1
if %tries% geq 60 (echo [x] Docker did not start. Open Docker Desktop yourself, then run this again. & goto :fail)
goto :waitdocker
:dockerok
echo [ok] Docker is running

rem --- First run: packages and settings -------------------------------------
node -e "for (const p of ['@fontsource-variable/inter','@fontsource-variable/space-grotesk','@fontsource-variable/jetbrains-mono','monaco-editor/package.json','next']) require.resolve(p,{paths:['apps/web']})" >nul 2>nul
if errorlevel 1 (
  echo [..] Installing missing packages...
  call npm install || goto :fail
)
if not exist .env copy .env.example .env >nul

rem --- Database ---------------------------------------------------------------
echo [..] Starting the database...
call npm run db:up --silent || goto :fail

rem --- Code sandbox image, first run only ------------------------------------
docker image inspect codeza-runner:latest >nul 2>nul && goto :runnerok
echo [..] Building the code sandbox, first run only...
call npm run runner:build || goto :fail
:runnerok

rem --- Tables and problems ---------------------------------------------------
node -e "process.exit(require('@prisma/client').Prisma.ModelName.DailySolve ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  call npm run db:generate || goto :fail
)
call npm run migrate:deploy -w @codeza/db --silent >nul || goto :fail
call npm run seed -w @codeza/db --silent -- --if-missing || goto :fail
echo [ok] Database ready

rem --- Open the browser once the site answers ---------------------------------
start "" /b powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; for($i=0;$i -lt 90;$i++){try{Invoke-WebRequest http://localhost:3000 -UseBasicParsing -TimeoutSec 90 | Out-Null; Start-Process 'http://localhost:3000'; break}catch{Start-Sleep 2}}"

echo.
echo   Codeza is starting at http://localhost:3000 (the browser opens by itself).
echo   To play yourself: use a normal window AND a private window, one account each.
echo   Close this window or press Ctrl+C to stop.
echo.
call npm run dev
goto :eof

:fail
echo.
echo   Something went wrong (see above). Fix it and run start.bat again.
pause
exit /b 1
