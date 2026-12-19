@echo off
setlocal
cd /d "%~dp0.."

REM Quick debug entry (Windows). Double-click to run.
REM Isolated debug data dir + sample BOM seed + DevTools.
REM Reset debug data: scripts\quick-debug.cmd --reset

set "PAUSE_AT_END="
echo %cmdcmdline% | find /i "%~nx0" >nul && set "PAUSE_AT_END=1"

if not exist "node_modules\electron\package.json" (
  echo [deps] node_modules not found, running npm install...
  call npm install
  if errorlevel 1 goto fail
)

echo [debug] data dir: .debug\data ^(isolated from production inventory^)
echo [debug] debug inventory starts empty, no sample data is imported
echo [debug] DevTools opens automatically, F12 toggles it
echo.

if "%~1"=="" (
  call npm run dev:debug
) else (
  call npm run dev:debug -- %*
)
if errorlevel 1 goto fail

if defined PAUSE_AT_END pause
exit /b 0

:fail
echo.
echo [error] failed to start the debug session, see the log above.
if defined PAUSE_AT_END pause
exit /b 1
