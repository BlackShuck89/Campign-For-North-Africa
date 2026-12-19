@echo off
cd /d "%~dp0" || exit /b 1
setlocal
if exist "runtime\node.exe" set "PATH=%CD%\runtime;%PATH%"
where node >nul 2>&1 || goto missing
if "%~1"=="" (
  node start.mjs --gui
) else (
  node start.mjs %*
)
if errorlevel 1 pause
exit /b
:missing
echo Use the Windows portable build or install Node.js 24 LTS from https://nodejs.org/.
pause
exit /b 1
