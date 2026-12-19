@echo off
cd /d "%~dp0"
echo Select local testing or trusted private LAN hosting.
choice /C LT /M "Local only (L) or trusted LAN (T)"
if errorlevel 2 (
  node server.mjs --lan
) else (
  node server.mjs
)
pause
