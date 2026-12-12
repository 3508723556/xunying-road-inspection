@echo off
cd /d "%~dp0"
if not exist "work\yolo-venv\Scripts\python.exe" (
  echo Run traffic-service\setup.ps1 first.
  pause
  exit /b 1
)
set "PYTHONUTF8=1"
set "YOLO_CONFIG_DIR=%~dp0work\yolo-config"
set "YOLO_WEIGHTS=%~dp0work\models\visdrone-yolov8s.pt"
"work\yolo-venv\Scripts\python.exe" -m uvicorn server:app --app-dir traffic-service --host 127.0.0.1 --port 8788
pause
