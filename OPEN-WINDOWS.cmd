@echo off
chcp 65001 >nul
title Shaiyan - Local Server
cd /d "%~dp0site"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js was not found. Install Node.js 24 or newer:
  echo https://nodejs.org/
  echo.
  pause
  exit /b 1
)

node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo.
  echo Node.js 24 or newer is required. Current version:
  node --version
  echo.
  pause
  exit /b 1
)

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 'http://127.0.0.1:4173/'; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; exit 1"
if not errorlevel 1 (
  start "" "http://127.0.0.1:4173/#/overview"
  exit /b 0
)

echo Starting Shaiyan. Keep this window open while using the site.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Milliseconds 900; Start-Process 'http://127.0.0.1:4173/#/overview'"
node server.js

if errorlevel 1 (
  echo.
  echo Failed to start. Check whether port 4173 is already in use.
  pause
)
