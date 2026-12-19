@echo off
cd /d "%~dp0" || exit /b 1
where node >nul 2>&1 || goto missing
node start.mjs %*
if errorlevel 1 pause
exit /b
:missing
echo Install Node.js 24 LTS from https://nodejs.org/ and reopen Start.cmd.
pause
exit /b 1
