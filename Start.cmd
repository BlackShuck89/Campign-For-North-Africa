@echo off
cd /d "%~dp0"
where node >nul 2>&1 || goto missing
choice /C LTO /M "Local (L), trusted LAN (T), or online via Cloudflare (O)"
if errorlevel 4 goto end
if errorlevel 3 goto online
if errorlevel 2 (
  node server.mjs --lan
) else (
  node server.mjs
)
goto end
:online
where cloudflared >nul 2>&1 || goto tunnel
node server.mjs --online
goto end
:tunnel
echo Install cloudflared and reopen Start.cmd. See README.md for the download.
goto end
:missing
echo Install Node.js 24 LTS and reopen Start.cmd.
:end
pause
