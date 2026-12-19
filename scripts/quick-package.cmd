@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0.."

REM Quick package entry (Windows). Double-click to run.
REM   scripts\quick-package.cmd             use npmmirror for Electron downloads
REM   scripts\quick-package.cmd --clean     remove old release\ first
REM   scripts\quick-package.cmd --official  use upstream Electron sources

set "PAUSE_AT_END="
echo %cmdcmdline% | find /i "%~nx0" >nul && set "PAUSE_AT_END=1"

set "USE_OFFICIAL="
set "CLEAN="
for %%a in (%*) do (
  if /i "%%~a"=="--official" set "USE_OFFICIAL=1"
  if /i "%%~a"=="--clean" set "CLEAN=1"
)

if not defined USE_OFFICIAL (
  set "ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/"
  set "ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/"
  echo [package] using npmmirror for Electron downloads ^(--official for upstream^)
)

if defined CLEAN (
  if exist release (
    echo [package] removing old release\ ...
    rmdir /s /q release
  )
)

if not exist "node_modules\electron\package.json" (
  echo [deps] node_modules not found, running npm install...
  call npm install
  if errorlevel 1 goto fail
)

echo [package] building main / preload / renderer ...
call npm run build
if errorlevel 1 goto fail

echo [package] creating Windows NSIS installer ...
call npx --no-install electron-builder --win --publish never
if errorlevel 1 goto fail

echo.
echo [done] artifacts:
for %%f in ("release\*.exe") do echo   installer: %%~ff
if exist "release\win-unpacked\Elec Inventory.exe" echo   portable:  %cd%\release\win-unpacked\Elec Inventory.exe
echo.

if defined PAUSE_AT_END pause
exit /b 0

:fail
echo.
echo [error] packaging failed, see the log above.
if defined PAUSE_AT_END pause
exit /b 1
