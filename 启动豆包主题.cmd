@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || goto failed
echo [%date% %time%] Starting Doubao Wallpaper > launcher.log
set "NODE=node.exe"
if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
"%NODE%" --version >> launcher.log 2>&1 || goto failed
if /i "%~1"=="--check" (
  "%NODE%" main.mjs --check
) else (
  "%NODE%" main.mjs
)
if errorlevel 1 goto failed
exit /b 0
:failed
echo Startup failed. See launcher.log in the project folder.
pause
exit /b 1
