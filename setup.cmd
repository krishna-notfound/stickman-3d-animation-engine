@echo off
rem Installs everything this project needs. Double-click it, or run: setup.cmd
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node is missing. Installing it with winget...
  winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements
  set "PATH=%ProgramFiles%\nodejs;%PATH%"
)
node scripts\setup.mjs %*
