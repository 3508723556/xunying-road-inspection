@echo off
setlocal
cd /d "%~dp0"
set "EAGLE_NODE=node"
where node >nul 2>nul
if errorlevel 1 (
  set "EAGLE_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
)
if not exist "node_modules\vinext\dist\cli.js" (
  echo Please run npm install in this project first.
  pause
  exit /b 1
)
echo Xunying: http://127.0.0.1:5174
"%EAGLE_NODE%" scripts\run-framework.mjs dev
pause
